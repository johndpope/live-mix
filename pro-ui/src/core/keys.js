// One table of the page's keys: `mod+shift+d` is ⇧⌘D on a Mac and Ctrl+Shift+D
// elsewhere. A letter does nothing while something is typed, a held key acts once,
// and a control that uses a key keeps it for itself.
import { MAC } from './gesture.js';
import { deepActive } from './float.js';
import { byTab, isPressed, onlyShown } from './press.js';
import { shared } from './shared.js';
import { stems } from './stems.js';

export { byTab, onlyShown };

const signs = { '⌘': 'mod', '⇧': 'shift', '⌥': 'alt', '⌃': 'ctrl', '⌫': 'backspace', '⌦': 'delete', '↩': 'enter', '⎋': 'escape', '⇥': 'tab', '←': 'arrowleft', '→': 'arrowright', '↑': 'arrowup', '↓': 'arrowdown', '␣': 'space' };
const other = { cmd: 'mod', command: 'mod', meta: 'mod', control: 'ctrl', option: 'alt', esc: 'escape', return: 'enter', del: 'delete', left: 'arrowleft', right: 'arrowright', up: 'arrowup', down: 'arrowdown', plus: '+' };
const drawn = { mod: ['⌘', 'Ctrl'], ctrl: ['⌃', 'Ctrl'], alt: ['⌥', 'Alt'], shift: ['⇧', 'Shift'], backspace: ['⌫', 'Backspace'], delete: ['⌦', 'Delete'], enter: ['↩', 'Enter'], escape: ['Esc', 'Esc'], tab: ['⇥', 'Tab'], space: ['Space', 'Space'], arrowleft: ['←', '←'], arrowright: ['→', '→'], arrowup: ['↑', '↑'], arrowdown: ['↓', '↓'], pageup: ['⇞', 'Page Up'], pagedown: ['⇟', 'Page Down'], home: ['↖', 'Home'], end: ['↘', 'End'] };

function one(text) {
  const parts = [];
  for (const bit of text.trim().split(/\+(?=.)/)) {
    let rest = bit.trim();
    while (rest && signs[rest[0]]) { parts.push(signs[rest[0]]); rest = rest.slice(1); }
    if (rest) parts.push(other[rest.toLowerCase()] ?? rest.toLowerCase());
  }
  const k = { mod: false, ctrl: false, alt: false, shift: false, key: '' };
  for (const p of parts) if (p in k && p !== 'key') k[p] = true; else k.key = p;
  return k;
}
// What the library's own elements do at a key has a name, and all of it is in this one
// table: the elements ask it, the key sheet and the tips read it, and `setKeys` changes
// it. Wherever a key is written, the name of a command stands for the keys it has now.
const commands = shared('commands', () => ({ __proto__: null }));
export const parseKeys = (text) => commands[text]?.parsed ?? (text === ',' ? [',']
  : text.split(/,\s+|\s+or\s+/)).map(one).filter((k) => k.key);
// `on` is who hears it while it has the focus, and what has none is the page's. `steps`
// goes on while its key is held; everything else is done once.
const name = (group, on, all) => { for (const [id, [keys, words, steps = false]] of Object.entries(all)) commands[id] ??= { id, group, on, label: words, keys, usual: keys, first: keys, parsed: parseKeys(keys), steps }; };
name('Edit', 'pro-timeline, pro-stage', {
  copy: ['mod+c', 'Copy'], cut: ['mod+x', 'Cut'], paste: ['mod+v', 'Paste'], duplicate: ['mod+d', 'Duplicate'], remove: ['backspace, delete', 'Remove'],
  'zoom-in': ['plus', 'Zoom in', true], 'zoom-out': ['-', 'Zoom out', true],
});
name('Timeline', 'pro-timeline', {
  split: ['s', 'Split at the playhead'], join: ['mod+j', 'Join'], mute: ['m', 'Mute'], mark: ['shift+m', 'Set a mark'], transition: ['shift+t', 'Transition on the cut'], close: ['shift+backspace, shift+delete', 'Remove and close up'],
  'choose-all': ['mod+a', 'Choose all'], 'choose-none': ['mod+shift+a', 'Choose none'],
  'range-in': ['i', 'Range starts here'], 'range-out': ['o', 'Range ends here'], 'to-range-in': ['shift+i', 'To the start of the range'], 'to-range-out': ['shift+o', 'To the end of the range'], 'range-clear': ['alt+x', 'No range'],
  'trim-in': ['[', 'Start of the clip to the playhead'], 'trim-out': [']', 'End of the clip to the playhead'], 'take-before': ['alt+[', 'Take before', true], 'take-after': ['alt+]', 'Next take', true],
  'zoom-all': ['0', 'All of it'], 'lanes-taller': ['alt+plus', 'Lanes taller', true], 'lanes-lower': ['alt+-', 'Lanes lower', true], 'lane-fold': ['shift+f', 'Fold the lane'],
});
name('Picture', 'pro-stage', {
  'to-front': ['shift+]', 'To the front'], forward: [']', 'Forward'], 'to-back': ['shift+[', 'To the back'], backward: ['[', 'Backward'],
  'picture-fit': ['shift+1', 'All of the picture'], 'picture-chosen': ['shift+2', 'What is chosen'], 'picture-full': ['0', 'Full size'],
});
name('Transport', '', {
  play: ['space', 'Play or pause'], 'play-start': ['shift+space', 'Play from the start mark'], 'to-start': ['home', 'To the start'], faster: ['l', 'Forward, again is faster'], back: ['j', 'Back, again is faster'], stop: ['k', 'Stop'], record: ['r', 'Record'],
});

// Other words that an app has for the same, for the key sheet to know that it is.
const OTHER = {
  duplicate: 'copy clone repeat', remove: 'delete erase clear', split: 'cut razor blade divide', join: 'merge glue', mark: 'marker', transition: 'dissolve fade', close: 'ripple delete', mute: 'silence disable enable',
  'choose-all': 'select', 'choose-none': 'select deselect', 'range-in': 'mark point', 'range-out': 'mark point', 'zoom-all': 'fit', 'picture-fit': 'fit', 'picture-full': 'actual 100', play: 'pause start stop',
};

export function spell(text, mac = MAC) {
  return parseKeys(text).map((k) => {
    const name = (n) => drawn[n]?.[mac ? 0 : 1] ?? (n.length === 1 ? n.toUpperCase() : n[0].toUpperCase() + n.slice(1));
    const all = [...(mac ? ['ctrl', 'alt', 'shift', 'mod'] : ['mod', 'ctrl', 'alt', 'shift']).filter((m) => k[m]), k.key].map(name);
    return mac ? all.join('') : all.join('+');
  }).join(', ');
}
// Words that name a key, as this machine writes it: "⌘ wheel" is "Ctrl wheel" on a PC,
// and `{play}` is what the command of that name, or the page's key of that name, has now.
export const keysOf = (text) => { const id = text.replace(/^\{(.*)\}$/, '$1'); return commands[id]?.keys ?? shared('keys', () => null)?.entries.find((x) => x.label === id)?.keys ?? id; };
const spelt = { '⌘': 'Ctrl', '⌥': 'Alt', '⇧': 'Shift', '⌃': 'Ctrl', '⌫': 'Backspace', '⌦': 'Delete' };
export const keyed = (words, mac = MAC) => { const text = words.replace(/\{([^{}]+)\}/g, (_, of) => spell(keysOf(of), mac)); return mac ? text : text.replace(/([⌘⌥⇧⌃]+)([^\s⌘⌥⇧⌃:|]+)|[⌘⌥⇧⌃⌫⌦]/gu, (t, mods) => (mods ? spell(t, mac) || t : spelt[t])); };
function fits(e, k) {
  const mod = MAC ? e.metaKey : e.ctrlKey, ctrl = MAC ? e.ctrlKey : e.ctrlKey && !k.mod;
  if (mod !== (k.mod || (!MAC && k.ctrl)) || (MAC && e.metaKey !== k.mod) || ctrl !== (k.ctrl && (MAC || !k.mod)) || e.altKey !== k.alt) return false;
  // With Shift most keyboards write ? on the key of /, and some need Shift for / itself.
  if (k.key === '/') return e.code === 'Slash' && /[?/]/.test(e.key) ? e.shiftKey === k.shift : e.key === '/' && !k.shift;
  const key = e.key === ' ' ? 'space' : e.key.toLowerCase(), letter = /^[a-z]$/.test(k.key);
  // A sign may need Shift to be typed at all, as ? does.
  if (e.shiftKey !== k.shift && (letter || k.shift || key.length > 1)) return false;
  // A keyboard with no Latin letters, or ⌥ on a Mac, writes another sign for D.
  const code = letter ? `Key${k.key.toUpperCase()}` : /^\d$/.test(k.key) ? `Digit${k.key}` : { '[': 'BracketLeft', ']': 'BracketRight', '-': 'Minus', '+': 'Equal' }[k.key];
  return key === k.key || (e.code === code && e.shiftKey === k.shift && !/^[a-z]$/.test(key));
}
// What a key asks of an element that has the focus: the name of a command, 'held' for
// one that was asked already and is still down, or nothing.
export function commandOf(e, el) {
  const it = Object.values(commands).find((c) => c.on && c.parsed.some((k) => fits(e, k)) && el.matches(c.on));
  return !it ? '' : e.repeat && !it.steps ? 'held' : it.id;
}
const isOurs = (it) => commands[it.id] === it;
// What a key is written on: a button, and then it is that which keeps it and shows it.
const ownerOf = (it) => (it.host?.keys === it.keys ? it.host : it);
// What a key began as that a person has changed, by its owner.
const began = new WeakMap();
const write = (it, keys) => { it.keys = keys; it.parsed = parseKeys(keys); };
export function rekey(it, keys) {
  // Of one row for several what has the key by the name of a command follows it.
  for (const x of it.all?.filter((x) => !commands[x.keys]) ?? [it]) {
    const owner = ownerOf(x); if (it.all && !isOurs(x)) { if (!began.has(owner)) began.set(owner, x.keys); if (owner !== x) owner.keys = keys; }
    write(x, keys);
  }
  for (const el of document.querySelectorAll('[keys], pro-keys-sheet')) el.touch?.();
}
// Another set of keys, by the names of the commands: setKeys({ split: 'mod+k' }). What it
// does not name has the library's own key. `own` is what the person changed on top of it.
export function setKeys(keys = {}, own = {}) { for (const c of Object.values(commands)) { c.usual = keys[c.id] ?? c.first; rekey(c, own[c.id] ?? c.usual); } }
// The rows of a key sheet: every key with a label, and each command once, while something
// on the page hears it. One key with one meaning is one row, where the library, a button and
// a line of a menu all have it, and then the app's words for it win.
const meant = (x) => stems(`${x.label} ${isOurs(x) ? `${x.id} ${OTHER[x.id] ?? ''}` : ''}`);
const each = (keys) => keys.split(/,\s+|\s+or\s+/), written = (k) => JSON.stringify(parseKeys(k));
const joined = (all) => [...new Map(all.flatMap(each).map((k) => [written(k), k])).values()].join(', ');
class Row {
  // What the app says of it: of several the last that counts now, as that is the one that has the key.
  get told() { const own = this.all.filter((x) => !isOurs(x)); return own.findLast((x) => x.when?.() ?? true) ?? own.at(-1); }
  get label() { return this.told.label; }
  get group() { return this.told.group || this.all[0].group; }
  get id() { return this.all[0].id; }
  get why() { return this.told.why; }
  get keys() { return joined(this.all.map((x) => commands[x.keys]?.keys ?? x.keys)); }
  get usual() { return joined(this.all.map((x) => (commands[x.keys] ?? x).usual ?? began.get(ownerOf(x)) ?? x.keys)); }
  when() { return this.all.some((x) => x.when?.() ?? true); }
}
const several = new WeakMap();
export function rowsOf(table) {
  const rows = [], put = (x) => {
    const c = commands[x.keys], has = c ?? x, keys = each(has.keys).map(written), words = meant(x); if (c && !c.on) c.when = x.when;
    const row = !isOurs(x) && rows.find((r) => (c ? r.all[0] === c : keys.some((k) => r.keys.has(k)) && words.some((w) => r.words.has(w))));
    if (!row) { rows.push({ all: c ? [c, x] : [x], keys: new Set(keys), words: new Set(words) }); return; }
    row.all.push(x); for (const k of keys) row.keys.add(k); for (const w of words) row.words.add(w);
  };
  if (table === pageKeys()) for (const c of Object.values(commands)) if (c.on && document.querySelector(c.on)) put(c);
  for (const x of table.entries) if (x.label) put(x);
  return rows.map(({ all }) => {
    const [x, ...more] = all; if (more.every((y) => commands[y.keys] === x && y.label === x.label)) return x;
    const by = ownerOf(x); if (!several.has(by)) several.set(by, new Row()); return Object.assign(several.get(by), { all });
  });
}
// Who has to have the focus for a command, as a selector, so that a key is told together with
// that. Nothing where the page itself hears one of its keys.
export function heardBy(id) {
  const c = commands[id], mine = new Set(c?.on && c.parsed.map((k) => JSON.stringify(k)));
  return mine.size && !pageKeys().entries.some((x) => (commands[x.keys] ?? x).parsed.some((k) => mine.has(JSON.stringify(k))) && (x.when?.() ?? true)) ? c.on : '';
}
// Whether this press is one of the keys written so: a menu that is open asks for its lines.
export const isKeys = (e, text) => parseKeys(text).some((k) => fits(e, k));
// Whether what has the focus takes letters.
export const typing = (el) => el?.matches?.('input:not([type=checkbox], [type=radio], [type=range], [type=button], [role=spinbutton]:not(:focus-visible)), textarea, select, [contenteditable=""], [contenteditable=true]') ?? false;
// The buttons and what stands for one. After a press Space is the page's, as `byTab` has it.
const usesSpace = (el) => el?.matches?.('button, summary, [role=button], [role=switch], [role=checkbox], [role=radio], [role=option], [role^=menuitem], [role=tab]') && byTab(el);
// Enter is a button's too, and a link's, and both presses are plain.
export const usesKey = (e, el) => (e.key === ' ' || (e.key === 'Enter' && !e.metaKey && !e.ctrlKey && !e.altKey)) && (usesSpace(el) || (e.key === 'Enter' && !isPressed(el) && el?.matches?.('a[href]')));
// A field that has the focus and holds what it held when it got it is not being typed in.
const still = (el) => el._was !== undefined && el._was === el.value;

export class ProKeys {
  constructor(root = document) {
    this.entries = [];
    root.addEventListener('keydown', (e) => this.hear(e));
  }
  // { keys, label, group, run(e), when(), once, inText }. `inText: 'still'` is also heard in a
  // field of ours where nothing is typed yet.
  add(entry) {
    const it = { group: '', once: true, inText: false, ...entry, parsed: parseKeys(entry.keys) };
    this.entries.push(it);
    return () => { this.entries = this.entries.filter((x) => x !== it); };
  }
  hear(e) {
    if (e.defaultPrevented || e.isComposing) return;
    const el = deepActive();
    const hits = this.entries.filter((x) => (commands[x.keys] ?? x).parsed.some((k) => fits(e, k)) && (x.inText === true || !typing(el) || (x.inText === 'still' && still(el))) && (x.when?.() ?? true));
    const it = hits.at(-1);
    if (!it || usesKey(e, el)) return;
    if (hits.length > 1 && !it.said) { it.said = true; console.warn(`pro-ui: ${it.keys} is on ${hits.map((h) => h.label || '?').join(' and ')}; the last one wins`); }
    e.preventDefault();
    if (e.key === ' ') addEventListener('keyup', (up) => up.key === ' ' && up.preventDefault(), { capture: true, once: true });
    if (!(e.repeat && it.once)) it.run(e);
  }
  // On while the key is down, or from one tap to the next: a tool that is lent.
  lend({ keys, on, off, ...more }) {
    let since = 0, is = false;
    const [k] = parseKeys(keys);
    const up = (e) => { if ((e.type === 'blur' || (e.key === ' ' ? 'space' : e.key.toLowerCase()) === k.key) && is && since && (e.type === 'blur' || e.timeStamp - since > 200)) { is = false; off(); } since = 0; };
    addEventListener('keyup', up, true); addEventListener('blur', up);
    const gone = this.add({ keys, ...more, run: (e) => { if (is) { is = false; since = 0; off(); } else { is = true; since = e.timeStamp; on(); } } });
    return () => { gone(); removeEventListener('keyup', up, true); removeEventListener('blur', up); };
  }
  list() { return this.entries.filter((x) => x.label).map(({ group, label, keys, when }) => ({ group, label, keys: spell(keys), off: !(when?.() ?? true) })); }
}
export const pageKeys = () => shared('keys', () => new ProKeys());

// `keys="mod+d"` on a button or a line of a menu makes the key press it. `when`
// says more about when it counts. A control in a part of the page that is hidden
// leaves its key to the part that is seen. With `anywhere` a key with ⌘ or Ctrl counts
// while something is typed too.
export const seen = (host) => host.isConnected && !host.closest('[hidden], [inert]');
export function keyOf(host, run, more = () => true, anywhere = false) {
  let off = null, now = '';
  return () => {
    const want = host.isConnected && host.keys && !onlyShown(host) ? host.keys : '';
    if (want === now) return;
    off?.(); off = null; now = want;
    if (want) off = pageKeys().add({ host, keys: want, inText: anywhere && parseKeys(want).every((k) => k.mod || k.ctrl), label: host.label || host.heading || host.textContent.trim(), group: host.group ?? '', when: () => !host.disabled && seen(host) && more(), run });
  };
}
