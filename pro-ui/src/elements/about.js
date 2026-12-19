// What can be said of a thing on the page, and how it is written down. The tip, the card
// beside it, `pro-info` and the answers of How do I…? all take it from here, so that a
// thing is explained in one way.
import { sheet, names, named, esc } from '../core/element.js';
import { forFinger } from '../core/float.js';
import { heardBy, keyed, spell } from '../core/keys.js';
import { entryFor, entryOf, help, nearest } from '../core/help.js';
import { address, gesture, picture } from '../core/help-pictures.js';
import { deepActive, inside as holds, up } from '../core/tree.js';
import { say } from '../core/value.js';
import { icon } from '../core/icons.js';
import { stops } from './helpers.js';
import { stateMark } from './state.js';

const isOn = (el) => Boolean(el.checked || el.on === true || ['aria-pressed', 'aria-checked', 'aria-expanded'].some((k) => el.getAttribute(k) === 'true'));
export const wordsIn = (el) => (el.localName === 'slot' ? el.assignedNodes({ flatten: true }).map((n) => n.textContent).join('') : el.innerText ?? el.textContent ?? '').replace(/\s+/g, ' ').trim();
export const nameOf = (el) => (el.getAttribute && named(el)) || el.heading || el.name || '';
// Its words, also where it draws them itself and what was written in it is not seen.
export const textIn = (el) => (wordsIn(el) || el.textContent.replace(/\s+/g, ' ').trim()).slice(0, 60);
// What draws the thing itself, for an element that is little else than the room others stand
// in (`static explains`): the line of a split. What is pointed at beside that is not the element.
const bodyIn = (el) => { const part = names[el.localName]?.explains; return part && el.shadowRoot?.querySelector(part); };
export const bodyOf = (el) => bodyIn(el) || el;
export const pathOf = (el) => { const all = [...up(el)]; return all.filter((n) => { const body = bodyIn(n); return !body || all.includes(body); }); };
const cut = (el) => [...el.childNodes].some((n) => n.localName === 'slot' || (n.nodeType === 3 && n.data.trim())) && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).textOverflow === 'ellipsis';
const button = 'button, [role=button]', works = `${button}, [role=slider], [role=spinbutton], input`;
const silent = (n) => n.localName === 'button' && n.getRootNode() !== document && !wordsIn(n) && n.getAttribute('aria-label');

// What an element says of its use. `{keys}` is the keys it has itself, as `{askKeys}` is those of
// that name, and where it has none the line goes. Any other name is a command, such as `{play}`.
// A third thing in a line asks the element whether that is so there: a list with no order moves none.
export const helpOf = (el, finger) => names[el?.localName]?.help?.[finger ? 'finger' : 'mouse']?.filter(([, , is]) => !is || is(el)).map(([how, what]) => { const own = /^\{(\w+)\}$/.exec(how)?.[1]; return [own in el.constructor.props ? spell(el[own] || '') : how, what]; }).filter(([how]) => how) ?? null;
// Lines an app wrote for a mouse, as a finger does them: a click is a tap, and what asks for a key is left out.
const HAND = [[/\b(d)ouble-click/gi, '$1ouble-tap'], [/\bRight-click/g, 'Hold'], [/\bright-click/g, 'hold'], [/\bClick/g, 'Tap'], [/\bclick/g, 'tap'], [/\bPoint at/g, 'Press'], [/\bpoint at/g, 'press']];
export const tapped = (lines) => lines.filter(([how]) => !/^([⇧⌘⌥⌃←→↑↓⌫⌦?{]|(Ctrl|Shift|Alt|Esc|Space|Enter|Delete|Tab)\b|.(?:$|,))/u.test(how)).map((line) => line.map((t) => HAND.reduce((s, [a, b]) => s.replace(a, b), t)));

// The entry that the book has for a thing, and the part it is of what it is drawn in. A
// button of an element of the library is a part of it (`data-part`), such as the mute of a
// lane. A choice of a `pro-segment` and a tab are drawn as a button: that has the entry of
// what it was made of, else it is the part of its value.
const valueOf = (n) => (n.localName === 'button' && n.value ? n.getRootNode().host : null);
const idOf = (n) => { const host = !n.dataset?.proHelp && valueOf(n); return host ? [...host.querySelectorAll('option, :scope > [tab]')].find((o) => (o.value ?? o.getAttribute('tab')) === n.value)?.dataset.proHelp : n.dataset?.proHelp; };
const partOf = (n) => n.dataset?.part || (valueOf(n) && n.value);
// What each button that an element of the library draws does, where the book of the app has
// no words for it.
const PARTS = {
  mute: 'Silences it. Press it again to hear it.', solo: 'Plays it alone. Press it again to hear the others too.', record: 'Says that the next recording goes onto it.', level: 'Sets how loud it is.', pan: 'Puts it nearer to the left or to the right.',
  hide: 'Takes it out of sight, or shows it again.', lock: 'Keeps it as it is, so that nothing changes it by mistake.', star: 'Marks it, so that you find it again.', fold: 'Folds it away, or opens it again.', height: 'Makes it taller or lower.',
  power: 'Turns it off, to see or to hear what it does, and on again.', peak: 'Says how loud it was at its loudest. Press it to begin again.', effects: 'Opens the effects it goes through.', order: 'Takes it to another place among the others.', reset: 'Puts it back as it was before anything was changed.', undo: 'Takes back the last change.', redo: 'Brings back what Undo took away last.', more: 'Opens a menu of what else there is.',
}, PLAYS = {
  start: 'Goes to the beginning.', previous: 'Goes to the mark before.', play: 'Plays it. Press it again to stop there.', stop: 'Stops it. Once it has stopped, it goes back to the beginning.', next: 'Goes to the next mark.', end: 'Goes to the end.', record: 'Records, until you press it again.',
  loop: 'Plays the same part again and again.', follow: 'Keeps the playhead in sight while it plays.', metronome: 'Ticks on each beat.', tap: 'Press it on each beat, and it takes that tempo.', speed: 'Plays it as fast as it was made.',
};
const wordsFor = (host, part) => (host.localName === 'pro-transport' && PLAYS[part]) || PARTS[part] || '';
// A label of now, such as Undo Cut the pause, says more than the entry's own.
const labelNow = (el, entry) => { const own = nameOf(el); return own.startsWith(`${entry.label} `) ? own : entry.label; };
// What says of itself why it is off, or what its value is: an element of the library, or
// anything with `data-pro-says`.
export const isOff = (el) => el.disabled || el.getAttribute?.('aria-disabled') === 'true';
const whyOf = (el) => (isOff(el) && (el.why || el.dataset?.proSays)) || '';
// Whether what is pointed at in a thing with an entry means that thing: a label of a knob is
// the knob, and a fader in a box is that fader. A button among others speaks for itself, and
// so does a control in a panel.
function means(n, inner) {
  if (!inner) return true; if (stops(n).length > 1) return false; if (inner.getRootNode().host !== n) return true;
  const beside = (s) => n.shadowRoot.querySelectorAll(s).length > 1; return !(inner.matches(button) && beside(works)) && !(inner.dataset.part && beside('[data-part]'));
}
// The nearest entry around a thing counts for it where there is nothing else to mean.
export function entryOn(path) {
  let inner = null, lib = null, on; const parts = [];
  for (const n of path) {
    if (n.nodeType !== 1) continue;
    if (names[n.localName]) lib ??= n; const id = idOf(n), part = partOf(n); if (part) parts.push({ el: n, lib, part });
    // A button that an element draws may be a part of what that stands in, further out: a device is folded in its chain.
    const all = on === undefined ? parts : parts.filter((p) => p.el.dataset.part), own = id && all.map((p) => ({ ...p, entry: help.get(`${id}.${p.part}`) })).find((p) => p.entry); if (own) return own;
    if (on === undefined) {
      const entry = id && nearest(id); if (entry) on = means(n, inner) ? { el: n, entry, lib } : null;
      if (entry && parts.some((p) => p.el === n)) return on;
    }
    if (on !== undefined && !parts.some((p) => p.el.dataset.part)) return on;
    if (!inner && (names[n.localName] || n.dataset?.proInfo || n.dataset?.proTip || n.title || silent(n))) inner = n;
  }
  return on ?? null;
}
// What a thing with no entry is a part of. A line of a menu is what its key does, unless it has words of its own.
const wholeOf = (path) => { for (const n of path) { const id = n.nodeType === 1 && idOf(n), entry = id ? nearest(id) : n.localName === 'pro-item' && !n.dataset.proInfo && entryFor(n.words, n.keys); if (entry) return entry; } return null; };

// Everything on the page that a selector finds, also in the shadow roots of an app's own elements.
export const deep = (selector, root = document) => [...root.querySelectorAll(selector), ...[...root.querySelectorAll('*')].filter((n) => n.shadowRoot && !names[n.localName]).flatMap((n) => deep(selector, n.shadowRoot))];
export const isSeen = (el) => { const r = el.isConnected && el.checkVisibility({ visibilityProperty: true }) && (el.offsetWidth || !el.getBoundingClientRect().width ? stops(el).concat(el) : [el]).map((n) => n.getBoundingClientRect()); return Boolean(r && r.some((x) => x.width && x.height)); };
const inside = (host, part) => { const all = [host, ...host.querySelectorAll('*')].flatMap((n) => (n.shadowRoot ? [...n.shadowRoot.querySelectorAll('[data-part], button')] : [])).filter((n) => n.dataset.part === part || (n.value && n.value === part)); return all.find(isSeen); };
// Where an entry stands on the page: the one that is selected, else one that is seen, else the
// first. A part is the part of that name in the element, or in what lies in it, of the first of
// these that has it. Where none has, such as for what is done with a clip, it is the whole.
function seats(id) {
  const all = deep(`[data-pro-help="${CSS.escape(id)}"]`).map((el) => (el.localName === 'option' ? inside(el.parentElement, el.value) ?? el.parentElement : bodyOf(el))), [, whole, part] = /^(.*)\.([^.]*)$/.exec(id) ?? [];
  if (all.length || !whole) { const now = all.filter(isSeen); return [...now.filter((el) => el.selected === true), ...now, ...all]; }
  const of = seats(whole); for (const el of of) { const it = inside(el, part); if (it) return [it]; }
  return of;
}
export const seat = (id) => seats(id)[0] ?? null;

// What has to be pressed before a key does anything: what hears it, such as a timeline, while
// the focus is somewhere else. For a thing in one of several that hear it, it is that one.
export function before(command, el = null, focus = deepActive()) {
  const on = heardBy(command); if (!on) return ''; const all = deep(on).filter(isSeen), of = all.filter((n) => el && holds(el, n)), mine = of.length ? of : all;
  return mine.some((n) => holds(focus, n)) ? '' : [...new Set(mine.map((n) => `“${help.get(idOf(n))?.label ?? (nameOf(n) || n.localName.slice(4))}”`))].join(' or ');
}

// A line of a list, a tree or a table has a tip of its own, or none: the entry of what it
// stands in is for the card.
const LINE = /^(option|treeitem|listitem|row)$/;
// What an app shows, a clip or a mark, has written its own name and its times down as its tip:
// at rest it says which one it is, and the card says what such a thing is.
const isContent = (el) => Boolean(el._tip) && el.dataset.proTip === el._tip;
// A name that the library gave the browser to show is shown here, as all others are, until it gives another or none. Why it is off is no name.
export function untitled(n) {
  if (n.nodeType !== 1 || !n.hasAttribute('title') || n.getRootNode() === document) return;
  if (n.dataset.proTip === n._titled) delete n.dataset.proTip; if (n.title && n.title !== n.getRootNode().host.why) n.dataset.proTip = n._titled = n.dataset.tipKeys ? `${n.title}||${n.dataset.tipKeys}` : n.title; n.removeAttribute('title');
}
// What is said of the first thing under the pointer that has something to say.
export function tipOf(path) {
  let it = entryOn(path), first = null, whole = ''; const end = it && path.indexOf(it.el);
  if (it && path.slice(0, end).some((n) => LINE.test(n.getAttribute?.('role')))) { it = null; path = path.slice(0, end); }
  // A panel or a timeline with an entry is explained to who asks, and has no tip at rest.
  if (it && !isContent(it.el) && stops(it.el).length < 2) { const { el, entry, lib } = it; return { el, label: labelNow(el, entry) || nameOf(lib ?? el) || wordsIn(el), what: '', says: whyOf(lib ?? el) || el.dataset?.proSays || '', keys: entry.keys || (typeof el.keys === 'string' ? el.keys : ''), id: entry.id }; }
  for (const n of path) {
    if (n.nodeType !== 1) continue;
    untitled(n); const own = (isOn(n) && n.dataset?.proTipOn) || n.dataset?.proTip || n.dataset?.tipPart;
    if (own || n.dataset?.proSays) { const [label, what = '', keys = ''] = (own || nameOf(n) || wordsIn(n).slice(0, 60)).split('|'); return { el: n, label, what, says: n.dataset.proSays ?? '', keys }; }
    if (first) continue;
    if (!whole && cut(n)) whole = wordsIn(n);
    const lib = names[n.localName]; if (lib?.tells) return null; // A meter says what it reads by itself.
    if (!lib) { const host = n.getRootNode().host?.localName; if (names[host] && host !== 'pro-button' && silent(n)) first = { el: n, label: silent(n), what: '', says: isOff(n) ? whyOf(n.getRootNode().host) : '', keys: '' }; else continue; } else {
      const label = nameOf(n), words = [n, ...[...n.shadowRoot?.children ?? []].filter((x) => !x.hidden)].map(wordsIn).join(' '), seen = !label || words.includes(label), why = whyOf(n);
      const keys = typeof n.keys === 'string' ? n.keys : '';
      first = why ? { el: n, label: label || wordsIn(n), what: '', says: why, keys } : whole ? { el: n, label: whole, what: '', keys: '' } : label && !seen && (!n.children.length || n.shadowRoot?.querySelector('.drawn, .has:not([hidden])')) ? { el: n, label, what: '', keys } : { el: n };
    }
    if (first?.label) return first;
  }
  return null;
}

// A button that has a sentence needs no line that says it is pressed.
export const worth = (lines, said) => lines.filter(([, what]) => !(said && what === 'Does it'));

// All that can be said of it: by its entry, else in words of the app on the page, else in
// what the library knows of its own.
export function about(path, tip = tipOf(path)) {
  const at = (n) => path.indexOf(n); let it = entryOn(path); const near = path.find((n) => n.nodeType === 1 && (n.dataset?.proInfo || names[n.localName]));
  // What has a name of its own in a thing with an entry is that one, and a part of the thing.
  if (it && tip && at(tip.el) < at(it.el)) it = null;
  const drawn = !it && tip && at(tip.el) < at(near) && tip.el.matches(`${button}, [data-part]`), el = it?.el ?? (drawn || (tip && !(at(tip.el) < at(near))) ? tip.el : near); if (!el) return null;
  if (tip && at(tip.el) > at(el)) tip = null;
  // What has an entry has the gestures of what it is, and not of what it lies in.
  const lib = it ? it.lib : !drawn && names[near?.localName] ? near : null, t = lib ?? el, C = names[lib?.localName] ?? {}, entry = it?.entry, content = entry && tip?.el === el && isContent(el), whole = entry ? content && entry : wholeOf(path.slice(at(el)));
  // A menu with no name is called what opens it is called, and not all that is in it.
  const opens = el.localName === 'pro-menu' && el.querySelector('[slot=open]');
  const label = (entry && !content && labelNow(el, entry)) || tip?.label || nameOf(el) || (opens && (nameOf(opens) || wordsIn(opens))) || textIn(el);
  // The value is its own only where the focus is on it, or on the one thing in it: a fade of a clip is not the clip's.
  const all = t.tabIndex < 0 ? stops(t) : [], own = all[0]?.getAttribute('aria-label'), inner = all.length === 1 || (all.length && (!own || own.startsWith(label))) ? all[0] : t;
  // To be chosen is not to be on, and what a button beside or inside it is by its own name is not what it is.
  const { host: holds } = inner.getRootNode(), its = holds && holds !== t ? nameOf(holds) : own, mine = inner === t || (its ? [label, nameOf(t)].some((n) => n && its.startsWith(n)) : holds === t || all.length === 1);
  const on = !mine || 'selected' in t || inner.getAttribute?.('role') === 'radio' ? null : inner.getAttribute?.('aria-checked') ?? inner.getAttribute?.('aria-pressed');
  const value = (typeof t.position === 'number' || typeof t.axis === 'function') && t.text ? t.text : (!isOff(t) && el.dataset.proSays) || ({ true: 'On', false: 'Off' }[on] ?? inner.getAttribute?.('aria-valuetext') ?? (content ? tip.what : ''));
  // Its own number stands in what a double click does.
  const back = typeof t.format === 'function' || typeof t.position === 'number' ? { at: t.rest } : null, rest = back && Number.isFinite(back.at) && typeof t.parse === 'function' ? (t.format ? t.format(back.at) : say(back.at, t)) : '';
  const asks = path.find((n) => n.hintsFor), lines = (finger) => (asks && pathOf(t).includes(asks) && asks.hintsFor(path, finger)) || helpOf(lib, finger) || [];
  const how = (finger) => worth(lines(finger), says || whole).map(([a, what]) => [keyed(a), rest && /double/i.test(a) && /back|reset|usual|default|began/i.test(what) ? `Back to ${rest}` : keyed(what)]);
  // Why it is off is said once: a tip that says the same gives way to it.
  const host = names[el.getRootNode().host?.localName] ? el.getRootNode().host : null, why = isOff(t) ? t.why || el.dataset.proSays || entry?.first || host?.why || 'Off' : '';
  // Its own words, else those of the button that it is with what its tip adds, else those of the whole that it is a part of, by its name.
  const part = host ? path.slice(at(el), at(host)).find((n) => n.dataset?.part)?.dataset.part : '';
  const says = entry?.how || el.dataset.proInfo || [part && wordsFor(host, part), tip && tip.what !== why && tip.what].filter(Boolean).join(' '), of = whole?.label ?? (drawn ? nameOf(host ?? near) : ''), from = (!says || content) && (whole || drawn) && of !== label ? of : '';
  return { ...entry, id: entry?.id ?? '', el, label, what: says || whole?.how || C.says || (drawn ? names[near.localName]?.says : '') || '', from, of: from || of === label || (entry && !content) ? '' : of, general: !says && !whole, gestures: how, why, value, keys: entry?.keys || tip?.keys || (typeof t.keys === 'string' ? t.keys : ''), picture: entry?.picture || el.dataset.proPicture || '', then: el.dataset.proAfter ?? '' };
}
// What a screen reader is told of it: its name and what it does, and the name only where
// the thing is called something else. What the library alone knows of it is not told: a
// button is a button. Nor is what the whole does on each button in it. What is read out is
// one text, with one full stop between its parts.
export const inOne = (...all) => all.filter(Boolean).reduce((a, b) => `${a}${/[.!?…]$/.test(a) ? '' : '.'} ${b}`, '…').slice(2);
export const spoken = (it, label = '') => { const says = it.el.dataset.proSays, said = says || it.id || it.el.dataset.proInfo || it.el.dataset.proTip; return said ? inOne(it.label.trim() === label.trim() || !it.id ? '' : it.label, says, it.id || !(it.general || it.from) ? it.what : '') : ''; };

// The card: a picture, the name and its key, what the thing says of itself now, what it
// does, how a hand works it, and then the quiet lines.
export const aboutCss = sheet(`
  .about { display: grid; gap: 6u; align-content: start; overflow-wrap: anywhere; text-align: start; } .about p { margin: 0; } .about > svg, .about > img { width: 100%; height: auto; border-radius: var(--pro-radius); } .about > img { background: var(--pro-sunken); }
  /* A value that has no room beside the name stands under it. */ .top { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2u 8u; } .name { flex: 1 0 auto; max-width: 100%; font-weight: 600; } .value { color: var(--pro-muted); } .value:empty { display: none; } .top pro-keycap { flex: none; }
  .what { line-height: 1.45; } .why { display: flex; gap: 6u; align-items: center; } .why .icon { flex: none; width: 12u; height: 12u; margin: 0 calc((var(--pro-icon) - 12u) / 2); color: var(--pro-muted); } .first .icon { color: var(--pro-accent); }
  /* What a hand does goes on to a second line before what comes of it is left without room. */ dl { display: grid; grid-template-columns: fit-content(max(58%, 100% - 100u)) minmax(0, 1fr); gap: 2u 12u; margin: 0; font-size: var(--pro-label-size); } dt { display: flex; gap: 6u; align-items: center; } dt svg { flex: none; width: var(--pro-icon); height: var(--pro-icon); color: var(--pro-muted); } dd { margin: 0; } dd, .quiet { color: color-mix(in srgb, var(--pro-text) 25%, var(--pro-muted)); } .quiet { font-size: var(--pro-label-size); } .quiet b { font-weight: 400; color: var(--pro-text); margin-inline-end: 4u; } .what b { font-weight: 600; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 6u; } .two span { display: block; font-size: var(--pro-label-size); color: var(--pro-muted); } .two img { display: block; width: 100%; border-radius: var(--pro-radius); background: var(--pro-sunken); }
`);
const img = (src) => `<img src="${esc(src)}" alt="">`;
const quiet = (word, text) => (text ? `<p class="quiet"><b>${word}</b> ${esc(text)}</p>` : '');
export function cardOf(it, { finger = forFinger(it.el ?? undefined), first = false, focus } = {}) {
  const command = it.command ?? /^\{(.+)\}$/.exec(entryOf(it.id)?.keys)?.[1], at = it.keys && !finger && !first && before(command, it.el, focus);
  const lines = it.gestures?.(finger) ?? [], what = it.what ?? it.how, drawn = picture(it.picture) || (address(it.picture ?? '') ? img(it.picture) : '');
  // `data-pro-picture` shows it, and with `data-pro-after` what it does to that picture.
  return `<div class="about">${it.then ? `<div class="two"><div>${img(it.picture)}<span>Before</span></div><div>${img(it.then)}<span>After</span></div></div>` : drawn}<div class="top"><span class="name">${esc(it.label)}</span><span class="value number">${esc(it.value ?? '')}</span>${it.keys ? `<pro-keycap keys="${esc(it.keys)}"></pro-keycap>` : ''}</div>${it.why ? `<div class="why">${stateMark('off', true)}<span>${esc(it.why)}</span></div>` : ''}${first ? `<div class="why first">${icon('info')}<span>${esc(it.first || 'It is not on the page now.')}</span></div>` : ''}${what ? `<p class="what">${it.from ? `<b>${esc(it.from)}:</b> ` : ''}${esc(what)}</p>` : ''}${lines.length ? `<dl>${lines.map(([how, does]) => `<dt>${gesture(how) || '<svg aria-hidden="true"></svg>'}${esc(how)}</dt><dd>${esc(does)}</dd>`).join('')}</dl>` : ''}${quiet('Key', at && `Press ${at} first.`)}${quiet('Next', it.after)}${quiet('Part of', it.of)}${quiet('Where', it.where)}</div>`;
}
