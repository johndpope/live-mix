// What everything that is pressed or opened here shares: a line of a list and how
// it is walked, the signs of a state, and the small rules of a press.
import { sheet, esc, describe } from '../core/element.js';
import { aim, byFinger } from '../core/float.js';
import { drag, noClick } from '../core/gesture.js';
import { icon } from '../core/icons.js';
import { isKeys, onlyShown, pageKeys, seen, spell } from '../core/keys.js';
import { takesSpace } from '../core/press.js';
import { nextOf } from '../core/roving.js';
import { reveal } from '../core/scroll.js';
import { tell } from '../core/text.js';
import { pressed, tint } from '../core/tint.js';
import { stateColour, stateMark, stateName, stateWord } from './state.js';


// Something works, waits, or stands beside its words. With less motion asked for
// the turning mark is three still dots.
export const signCss = sheet(`
  .turn { display: grid; place-items: center; flex: none; width: 12u; height: 12u; border-radius: 50%; border: 2px solid currentColor; border-right-color: transparent; animation: turn .9s linear infinite; }
  @keyframes turn { to { transform: rotate(1turn); } }
  @keyframes wait { 0%, 49.9% { --e: var(--pro-accent); } 50%, 100% { --e: var(--pro-line); } }
  @media (prefers-reduced-motion: reduce) { .turn { border: 0; } .turn::before { content: "•••"; font-size: var(--pro-hint-size); letter-spacing: -1px; } }
  .sw { flex: none; display: block; width: var(--pro-icon); height: var(--pro-icon); border-radius: 2px; background: var(--c); box-shadow: inset 0 0 0 1px var(--pro-edge); }
  [aria-disabled=true] :is(.sw, .pic) { opacity: .5; }
  .pic { flex: none; display: block; width: var(--pro-icon); height: var(--pro-icon); object-fit: cover; border-radius: 2px; background: var(--pro-sunken); }
  .dots { display: flex; flex-wrap: wrap; flex: 0 999 auto; gap: 2u; min-width: 6u; height: 10u; overflow: hidden; } .dots i { width: 6u; height: 10u; border-radius: 1u; }
  .badge { min-width: 14u; height: 14u; padding: 0 4u; border-radius: 7u; background: var(--pro-accent); color: var(--pro-on-accent); font: 600 var(--pro-hint-size)/14u var(--pro-font); text-align: center; font-variant-numeric: tabular-nums; }
  .wrong-why { display: flex; gap: var(--pro-gap); align-items: flex-start; font-size: var(--pro-text-size); color: var(--pro-danger); padding: 2u 0; } .wrong-why .icon { flex: none; }
`);
export const hasLead = (o) => Boolean(o.icon || o.color || o.picture || o.drawing === 'beside');
export const nameHtml = (o) => (o.drawing === 'alone' ? ownHtml(o) : o.html ?? esc(o.label));
export const TURN = '<span class="turn"></span>';
// An option may be drawn by the page, in a slot of its value: before its words, or alone in place of them.
const ownHtml = (o) => `<slot name="${esc(o.value)}">${o.drawing === 'alone' ? esc(o.label) : ''}</slot>`;
export const lead = (o) => (o.drawing === 'beside' ? ownHtml(o) : o.picture ? `<img class="pic" src="${esc(o.picture)}" alt="" loading="lazy">` : o.color ? `<i class="sw" data-css="--c:${esc(tint(o.color))}"></i>` : o.icon ? icon(o.icon) : '');

// What stands behind a thing, a small square in the colour of each: six at most, and
// one that has no room falls to a second line, which is not seen, so none is cut.
export const dotsHtml = (all) => (Array.isArray(all) ? all : all.match(/[^\s(]+(\([^)]*\))?/g) ?? []).slice(0, 6).map((c) => `<i data-css="background:${esc(tint(c))}"></i>`).join('');

// The state of a thing where it stands among drawings, in a button or over a picture, and so is as large as they are.
// Its sign, its word and its colour are those of the one table in state.js, but a ring that turns is muted.
export const signOf = (is) => (!is ? '' : stateName(is) === 'busy' ? TURN : stateMark(is, true));
export const stateSign = (is) => { const s = signOf(is), word = esc(stateWord(is)); return s && `<span class="state" role="img" aria-label="${word}" title="${word}" data-css="color:var(--pro-${s === TURN ? 'muted' : stateColour(is)})">${s}</span>`; };

export const listCss = sheet(`
  .float.pop { padding: 0; --pro-corners: initial; --pro-ring-offset: initial; --pro-joint: initial; } .float.pop:popover-open { display: flex; flex-direction: column; overflow: hidden; }
  .list { flex: 1 1 auto; min-height: 0; min-width: 120u; max-height: min(420u, 80vh); overflow: auto; overscroll-behavior: contain; touch-action: pan-y; padding: var(--pro-gap); }
  .item { display: flex; align-items: center; gap: 6u; min-height: max(var(--pro-row), var(--pro-least)); padding: 0 8u 0 4u; border-radius: 2px; text-align: left; touch-action: pan-y; }
  .item > .lead:first-child, .item > .t:first-child { margin-left: 4u; } .tick, .lead { flex: none; min-width: var(--pro-icon); display: grid; place-items: center; }
  .item .pic { width: 32u; height: 32u; } .item:has(.pic) { min-height: 38u; }
  .t { flex: 1; min-width: 0; display: grid; } .t > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .detail { font-size: var(--pro-label-size); color: var(--pro-muted); padding-bottom: 3u; } .item:has(.detail:not([hidden])) .n { padding-top: 3u; } .detail.why { white-space: normal; max-width: 220u; }
  .side { flex: none; max-width: 50%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding-left: 12u; font-size: var(--pro-label-size); color: var(--pro-muted); }
  .hint { flex: none; display: var(--pro-keys); font: var(--pro-hint-size)/1.2 var(--pro-figures); color: var(--pro-muted); padding-left: 16u; }
  .item.danger { color: var(--pro-danger); } .item[aria-disabled=true] { color: var(--pro-off); } .item[aria-disabled=true] :is(.hint, .side, .into) { color: inherit; }
  .item.at { background: var(--pro-accent); color: var(--pro-on-accent); } .item.at :is(.hint, .side, .detail) { color: inherit; }
  .item.at[aria-disabled=true] { background: var(--pro-accent-soft); color: var(--pro-text); }
  .group { position: sticky; z-index: 1; top: calc(var(--pro-gap) * -1); display: flex; align-items: center; gap: 6u; min-height: var(--pro-small); padding: 4u 8u 2u calc(var(--pro-icon) + 10u); font-size: var(--pro-label-size); color: var(--pro-muted); background: var(--pro-raised); }
  .group .many { margin-left: auto; font: var(--pro-hint-size)/1.2 var(--pro-figures); }
  ::slotted(hr) { border: 0; border-top: 1px solid var(--rule); margin: var(--pro-gap); } ::slotted(hr[data-none]) { display: none; }
  ::slotted([row]) { display: flex; align-items: center; gap: var(--pro-gap); min-height: max(var(--pro-row), var(--pro-least)); padding: 2u 8u; }
  .tool { flex: none; display: grid; place-items: center; width: max(var(--pro-row), var(--pro-least)); align-self: stretch; margin-left: -4u; color: var(--pro-muted); border-radius: 2px; } .tool .icon { width: 14u; height: 14u; } .at .tool { color: inherit; } .tool:active { background: ${pressed()}; } @hover { .item:not(.at) .tool:not(.is) { visibility: hidden; } .tool:hover .icon { stroke-width: 2.4; } } .item:has(.tool) { padding-right: 4u; }
  .none { padding: 8u 12u; color: var(--pro-muted); }
  .find { flex: none; display: flex; align-items: center; gap: 6u; height: max(calc(var(--pro-row) + 4u), var(--pro-least)); padding: 0 8u; border-bottom: 1px solid var(--rule); color: var(--pro-muted); }
  .find input { flex: 1; min-width: 0; width: 0; height: 100%; border: 0; padding: 0; background: none; outline: none; text-overflow: ellipsis; color: var(--pro-text); font-size: max(var(--pro-text-size), var(--pro-type-size)); -webkit-user-select: text; user-select: text; } .find input::placeholder { color: var(--pro-muted); opacity: 1; }
`);

// One line. `tick` is the chosen one (left out, no place is kept for it), `leads` keeps the place of a drawing free on
// every line when one of them has one.
export const lineHtml = (o, i, { tick, leads, all, foot, role = 'option' } = {}) => `<div class="item${o.danger ? ' danger' : ''}" role="${role}" data-i="${i}"${o.drawing ? ` aria-label="${esc(o.label)}"` : ''} aria-selected="${Boolean(tick)}"${o.disabled ? ' aria-disabled="true"' : ''}${o.why && o.disabled ? ` aria-description="${esc(o.why)}"` : toolsOf(o).length ? ` aria-description="${esc(toolsOf(o).filter((t) => t.keys).map((t) => `${t.label}: ${t.keys}`).join('. '))}"` : ''}${all ? ` aria-setsize="${all}" aria-posinset="${i + 1}"` : ''}>${
  tick === undefined ? '' : `<span class="tick">${tick ? icon('check') : ''}</span>`}${leads ? `<span class="lead">${lead(o)}</span>` : ''}<span class="t"><span class="n">${nameHtml(o)}</span>${
  /* Under the list more is said of the line that is lit. */ foot ? '' : o.disabled && o.why ? `<span class="detail why">${esc(o.why)}</span>` : o.detail ? `<span class="detail">${esc(o.detail)}</span>` : ''}</span>${o.note ? `<span class="side">${esc(o.note)}</span>` : ''}${o.keys ? `<span class="hint">${esc(spell(o.keys))}</span>` : ''}${toolsOf(o).map((t) => toolHtml(t, o)).join('')}</div>`;

// What an app can do with a line besides choosing it: `removable`, and `tools`, a list of
// { name, icon, label, keys }. They stand at its end, under the pointer and always under a finger.
const REMOVE = { value: 'remove', icon: 'close', label: 'Remove', keys: 'delete' };
const toolsOf = (o) => [...(typeof o.tools === 'string' ? JSON.parse(o.tools || '[]') : o.tools ?? []), ...(o.removable ? [REMOVE] : [])];
export const toolHtml = ({ value, icon: sign, label, keys = '' }, o, kind = '', is) => `<button type="button" class="tool ${kind}${is ? ' is' : ''}" data-tool="${esc(value)}" tabindex="-1" aria-label="${esc(label)} ${esc(o.label)}"${is === undefined ? '' : ` aria-pressed="${Boolean(is)}"`} data-pro-tip="${esc(`${label} ${o.label}`.replaceAll('|', '/'))}||${esc(keys)}">${icon(sign)}</button>`;
export const useTool = (host, o, tool) => (tool === 'remove' ? host.emit('remove', { value: o.value }) : host.emit('tool', { value: o.value, tool }));
// A press on one of them chooses nothing.
export function onTool(list, use) { for (const t of ['pointerup', 'click']) list.addEventListener(t, (e) => { const b = e.target.closest('.tool'); if (!b) return; e.stopImmediatePropagation(); if (t === 'click' && b.dataset.tool) use(Number(b.closest('[data-i]').dataset.i), b.dataset.tool); }, true); }
// The same from the keys. In a search Delete is the line's where it would take no letter,
// and ⌫ alone never is: who clears a word with it presses once more than needed.
export function toolKey(host, e, o, field) {
  const last = field && field.selectionStart === field.value.length, away = !field ? 'delete, backspace' : !field.value ? 'delete, mod+backspace' : last ? 'delete' : '';
  const tool = o && !e.isComposing && toolsOf(o).find((t) => isKeys(e, t === REMOVE ? away : t.keys ?? ''));
  if (!tool) return false;
  e.preventDefault(); e.stopPropagation(); if (!e.repeat) useTool(host, o, tool.value);
  return true;
}

// A list walked by the keys and by the pointer while the focus stays where it is,
// in a field above it or on the list. Everything goes by number, so a list that
// keeps only what is in view in the page is walked the same way.
export function walker({ list, size, off = () => false, text = () => '', line = (i) => list.querySelector(`[data-i="${i}"]`), show, take, aimed, tellOn = () => list, settled = () => true, head = 0 }) {
  let at = -1, lay = null, sought = '', since = 0, found = false;
  const w = {
    get at() { return at; },
    to(i, quiet) {
      if (i >= size() || i < 0 || off(i)) i = -1;
      const was = at; at = i;
      show?.(i);
      const el = i < 0 ? null : line(i);
      aim(list, el, tellOn());
      if (el && head) reveal(list, el, typeof head === 'function' ? head() : head);
      const n = el?.querySelector('.n'); if (n && n.scrollWidth > n.clientWidth) n.title = n.textContent;
      if (i !== was && !quiet) aimed?.(i);
    },
    // This one, or the next that can be reached, going round at the ends.
    near(i, way) { const all = size(); for (let k = 0; k < all; k += 1, i = (i + way + all) % all) if (!off(i)) { w.to(i); return; } },
    // Letters go to a field when there is one, and Home and End are its own too.
    key(e, field) {
      if (e.metaKey || e.ctrlKey || e.isComposing) return false;
      const to = field && /^(Home|End)$/.test(e.key) ? undefined : nextOf(e.key, at, size() || 1, { wrap: true }), takes = e.key === 'Enter' || (!field && takesSpace(e, list));
      if (to !== undefined || takes) { e.preventDefault(); e.stopPropagation(); if (!takes) w.near(to, /^(ArrowDown|Home|PageUp)$/.test(e.key) ? 1 : -1); else if (at >= 0) take(at, e); return true; }
      if (field || e.key.length !== 1 || e.key === ' ') return false;
      const on = found && performance.now() - since < 700, i = w.typed(e.key, at);
      if (i >= 0) w.to(i);
      // A letter that finds nothing is one of the name while that is being typed.
      found = i >= 0 || on; if (found) { e.preventDefault(); e.stopPropagation(); } else if (onlyShown(list)) sought = ''; // The app has that one.
      return true;
    },
    // The number of the line whose name begins with what was typed just now.
    typed(key, from = -1) {
      const now = performance.now(), all = size();
      sought = now - since < 700 ? sought + key.toLowerCase() : key.toLowerCase(); since = now;
      // One letter goes on to the next name with it, more letters may still mean this one.
      const start = sought.length > 1 ? Math.max(0, from) : from + 1;
      for (let k = 0; k < all; k += 1) { const i = (start + k) % all; if (!off(i) && text(i).trim().toLowerCase().startsWith(sought)) return i; }
      return -1;
    },
    fresh() { at = -1; lay = null; },
  };
  const of = (e) => Number(e.composedPath().find((n) => n.dataset?.i !== undefined && list.contains(n))?.dataset.i ?? -1);
  // A pointer that lies still never takes the choice back from the keys.
  list.addEventListener('pointermove', (e) => { const p = `${e.clientX} ${e.clientY}`; if (p !== lay) { if (lay && e.pointerType !== 'touch') { const i = of(e); if (i !== at) w.to(i); } lay = p; } });
  list.addEventListener('mousedown', (e) => { if (!e.composedPath()[0].matches?.('input')) e.preventDefault(); });
  // A mouse may press, go along and let go in one movement. A finger may be on its
  // way to scroll, so for it only a tap counts.
  list.addEventListener('pointerup', (e) => { if (e.pointerType === 'touch' || e.button || !settled(e)) return; const i = of(e); if (i >= 0) { take(i, e); noClick(); } });
  list.addEventListener('click', (e) => { const i = of(e); if (i >= 0) take(i, e); });
  return w;
}

// Whether what a person asks for may be done here. The app may say no in `beforechange`, and
// with `controlled` it does it itself.
export const may = (host, from, to) => host.emit('beforechange', { from, to }, { asks: true, within: true }) && !host.controlled;
// Turns a thing on or off as a person does. Several that differ become on.
// With `three` neither of the two is a choice as well: on, off, left as it is.
export function flip(host, to = host.mixed ? true : host.three && !host.on ? null : !host.on) {
  const from = host.mixed ? null : host.on;
  if (from === to || !may(host, from, to)) return;
  if ('mixed' in host) host.mixed = to === null;
  if (to !== null) host.on = to;
  host.emit('input', { value: to });
  host.emit('change', { from, to });
}
export function unflip(host, v) { if ('mixed' in host) host.mixed = v === null; if (v !== null) host.on = v; host.emit('input', { value: v }); }
// In a form one that is on posts its `value`, and one that is off posts nothing, as the
// browser's own does. `off-value="0"` posts that, for a server that has to be told.
export const posts = (host) => (host.mixed ? null : host.on ? host.value : host.offValue || null);

// What cannot be taken back is asked first: true once the second press comes,
// within three seconds and not as the second half of a double click. With
// `confirm-for="touch"` only a finger is asked, since a mouse sees what it is over.
export function sure(host) {
  if (!host.confirm || (host.confirmFor === 'touch' && !byFinger())) return true;
  const since = performance.now() - host._asks;
  if (host._asks && since < 300) return false;
  if (host._asks) { unsure(host); return true; }
  host._asks = performance.now(); host._asking = setTimeout(() => unsure(host), 3000);
  host.touch(); tell(host.confirm);
  return false;
}
export function unsure(host) { clearTimeout(host._asking); if (host._asks) { host._asks = 0; host.touch(); } }

// A button that goes on while it is held.
export function repeats(el, go, { first = 400, every = 150 } = {}) {
  let timer = 0;
  const stop = () => clearTimeout(timer), again = () => { go(); timer = setTimeout(again, every); };
  drag(el, { slop: Infinity, start: () => { if (go() === false) return false; timer = setTimeout(again, first); return undefined; }, click: stop, end: stop, cancel: stop });
  for (const t of ['click', 'contextmenu']) el.addEventListener(t, (e) => { e.preventDefault(); e.stopPropagation(); if (t === 'click' && !e.detail) go(); });
}

// A mouse opens a list as it goes down. A finger may be on its way to scroll, so
// for it the list opens at a tap.
export function onPress(el, open) {
  let by = ''; // An older Safari does not say of a click what made it.
  el.addEventListener('pointerdown', (e) => { by = e.pointerType; if (e.button || by !== 'mouse') return; e.preventDefault(); open(e); });
  el.addEventListener('mousedown', (e) => e.preventDefault());
  el.addEventListener('click', (e) => { if (!e.detail || by !== 'mouse') open(e); });
}

// The button that Enter presses in a form, as in one of the browser's own: the first that sends
// it. `sends` presses it, and is false where the form has none.
export const senderOf = (form) => [...form?.elements ?? []].find((x) => x.type === 'submit' && x.matches('button, input, pro-button'));
export function sends(form) { const b = senderOf(form); if (b && !b.disabled) b.click(); return Boolean(b); }

// The options of a segment or a select, read from the page. `data-keys` presses one. A child with
// the value of one as its `slot` is the page's own drawing of it.
export const choices = (host) => { const own = new Set([...host.children].map((c) => c.slot)); return [...host.querySelectorAll('option')].map((o) => {
  const { icon: sign = '', color = '', picture = '', note = '', detail = '', why = '', keys = '', count = '', pips = '', tools = '', removable } = o.dataset, g = o.closest('optgroup');
  const drawing = !o.value || !own.has(o.value) ? '' : o.textContent.trim() ? 'beside' : 'alone';
  return { option: o, value: o.value, label: o.label || o.textContent.trim(), drawing, icon: sign, color, picture, note, detail, why, keys, count, pips, tools, removable: removable !== undefined && removable !== 'false', disabled: o.disabled, group: g?.label ?? '', groupCount: g?.dataset.count ?? '' };
}); };
// A `data-` word of the page's own on a choice or a tab stands on what is pressed for it as well, so an app that asks
// what was pressed finds it there. `ours` are those that the element reads itself.
export function ownWords(ours) {
  const taken = new Set(ours.map((k) => `data-${k}`)), their = (n) => n.startsWith('data-') && !n.startsWith('data-pro-') && !taken.has(n), all = (el) => el.getAttributeNames().filter(their);
  return { their, give: (from, to) => { for (const n of all(to)) if (!from.hasAttribute(n)) to.removeAttribute(n); for (const n of all(from)) to.setAttribute(n, from.getAttribute(n)); } };
}
export const OPTION_WORDS = ['icon', 'color', 'picture', 'keys', 'count', 'note', 'detail', 'why', 'pips', 'tools', 'removable'];
export function choiceKeys(host, options, pick) {
  const want = host.isConnected && !host.disabled && !onlyShown(host) ? options.filter((o) => o.keys && !o.disabled) : [], name = want.map((o) => `${o.keys} ${o.value}`).join();
  if (name === (host._keyed ?? '')) return;
  host._keyed = name; host._unkey?.forEach((off) => off());
  host._unkey = want.map((o) => pageKeys().add({ keys: o.keys, label: `${host.label}: ${o.label}`, when: () => !host.disabled && seen(host), run: (e) => pick(o.value, e) }));
}

// The words before a control. A name set by a script is written on the element
// too, since the row makes room for it by the attribute.
export function drawName(host) {
  if (host.label && host.getAttribute('label') !== host.label) host.setAttribute('label', host.label);
  const el = host.$('.name'); setText(el, host.label);
  // Whether it is cut is asked as the pointer comes: asked here, each control of a page would lay the whole page out as it is made.
  el.onpointerover = () => { el.title = el.scrollWidth > el.clientWidth ? host.label : ''; };
}
// The name over several to choose from, and under it why all of them are off.
export const overCss = '.label { padding: 0 0 4u; } .why { padding: 0 0 4u; margin-top: -2u; color: var(--pro-muted); overflow-wrap: break-word; }';
export const overHtml = '<div class="label"></div><div class="why" aria-hidden="true"></div>';
export function drawOver(host) {
  for (const [sel, text] of [['.label', host.label], ['.why', host.disabled ? host.why : '']]) { const el = host.$(sel); setText(el, text); el.hidden = !text; }
  describe(host, host.disabled ? host.why : '');
}
export const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
