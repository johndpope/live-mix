// The book of an app's help: what each thing is, what it does and how it is worked, by
// its id and written once. The tip, the card, Help mode, the search and an agent all read
// it here. What shows any of it is in the elements: `tips.js`, `help.js`, `info.js`.
import { isKeys, keyed, keysOf, spell } from './keys.js';
import { address, pictures } from './help-pictures.js';
import { NOISE, bare, stem, stems } from './stems.js';

const FIELDS = ['label', 'how', 'keys', 'after', 'first', 'where', 'picture'], DAY = 864e5;

// The books that were added, one over the other, and what they come to: every entry by its
// id with its parts after it, in the order they were written.
const books = [];
let table = null, index = null;
const all = () => { if (!table) { table = new Map(); index = null; for (const [id, it] of Object.entries(books.reduce(onto, {}))) lay(id, '', it); } return table; };
// A server may write a number or a yes where words are meant, as YAML does of 1 and On. That is
// read as text, and what cannot be is left out, so that one wrong entry spoils no other.
const object = (v) => typeof v === 'object' && v !== null && !Array.isArray(v), textOf = (v) => (v === null || /^(undefined|object|function)$/.test(typeof v) ? undefined : String(v));
const isText = (v) => v === undefined || v === null || /^(string|number)$/.test(typeof v);
// One book over another, entry by entry, field by field and part by part: what the later one
// does not say stays as it was.
const onto = (was, now) => { const all = { ...was }; for (const [id, it] of Object.entries(now)) { const old = all[id]; all[id] = !object(old) ? it : !object(it) ? old : { ...old, ...it, ...(object(old.parts) && object(it.parts) && { parts: onto(old.parts, it.parts) }) }; } return all; };
// A part has a label, keys and a picture of its own, and what it does not say it has from the
// whole. What comes next is about what was done, so with a `how` of its own it has its own.
function lay(id, part, own, whole = null) {
  const it = object(own) ? own : {}, of = (k, more = true) => textOf(it[k]) ?? (more ? whole?.[k] : '') ?? '';
  const words = (Array.isArray(it.words) ? it.words : textOf(it.words)?.split(/,\s*/) ?? []).map(textOf).filter(Boolean);
  const e = { id, part, own: it, whole, open: typeof it.open === 'function' ? it.open : whole?.open, words, label: of('label'), how: of('how'), keys: of('keys', false), after: of('after', !it.how), first: of('first'), where: of('where'), picture: of('picture', false) };
  table.set(id, e);
  for (const [name, x] of Object.entries(object(it.parts) ? it.parts : {})) lay(`${id}.${name}`, name, x, e);
}
// As it is read: `{split}` in its words is the key that the command has now.
const plain = (e) => ({ id: e.id, part: e.part, label: e.label, how: keyed(e.how), keys: e.keys && keysOf(e.keys), after: keyed(e.after), first: keyed(e.first), where: keyed(e.where), words: [...e.words], picture: e.picture });
export const entryOf = (id) => all().get(id) ?? null;
// What stands on the page with a part the book has not is explained by the whole.
export const nearest = (id) => { for (let k = id; k; k = k.replace(/\.?[^.]*$/, '')) if (all().has(k)) return plain(all().get(k)); return null; };

// The words a thing is found by, with the small words that make another thing of it: Go to Sound is not Sounds.
const full = (text) => bare(text).filter((w) => !/^(a|an|the)$/.test(w)).map(stem);

// The label says most about a thing, then what it does, which is the first sentence of its
// `how`, then how it is done, and then the rest. Another word for it weighs as its label does.
function read(item, { label = '', does = '', how = '', rest = '', words = [], weight = 1, keys = '', command = '' }) {
  const has = new Map(), put = (text, n) => { for (const w of stems(text)) has.set(w, Math.max(has.get(w) ?? 0, n)); };
  put(rest, 1); put(how, 2); put(does, 4); put(label, 6); put(words.join(' '), 6);
  return { item, has, weight, keys, label: [...new Set(stems(label))], full: full(label), whole: [label, ...words].map((x) => bare(x).join(' ')), called: new Set(stems([label, command, ...words].join(' '))) };
}
const ofBook = () => { all(); return index ??= [...table.values()].filter((e) => e.label).map((e) => {
  const [does, how = ''] = e.how.split(/(?<=[.!?])\s+(.*)/s), { whole } = e;
  return read(() => plain(e), { label: e.label, does: whole && !e.own.how ? '' : does, how, rest: `${e.where} ${e.after} ${e.first} ${whole ? `${whole.label} ${whole.how} ${whole.words.join(' ')}` : ''}`, words: e.words, weight: whole ? 1 : 1.25, keys: e.keys, command: /^\{(.+)\}$/.exec(e.keys)?.[1] });
}); };
// What else can be found, such as the commands of a palette: lists of what `plain` gives,
// from whoever knows them, and `places` says where one stands. What two of them name, such as
// the list of keys and the command that opens it, is one with all that is said. `command` is
// the name that an entry may have it by, as in `{back}`.
export const others = [], places = new WeakMap();
const said = () => {
  const by = new Map();
  for (const x of others.flatMap((fn) => fn())) { const label = bare(x.label).join(' '), was = by.get(label); if (!was) { if (label) by.set(label, x); continue; } was.how ||= x.how; was.keys ||= x.keys; was.command ??= x.command; was.words = [...was.words, ...x.words]; if (!places.has(was) && places.has(x)) places.set(was, places.get(x)); }
  return by;
};
// What the book names is found there and not twice: what has the label of an entry, or its
// key and a word of it, as Undo is Undo and redo. The key alone is not enough, since two
// things of a page may have one key.
const keysIn = (keys) => (keys ? spell(keysOf(keys)).split(', ') : []);
const twins = (book) => { const byKey = new Map(); for (const b of book) for (const k of keysIn(b.keys)) byKey.set(k, [...byKey.get(k) ?? [], b]); return (x) => keysIn(x.keys).flatMap((k) => byKey.get(k) ?? []).find((b) => [...x.called].some((w) => b.called.has(w))); };
const outside = () => {
  const book = ofBook(), have = new Set(book.map((x) => x.whole[0])), twin = twins(book);
  return [...said()].filter(([label]) => !have.has(label)).map(([, { command, ...x }]) => read(() => x, { label: x.label, command, rest: `${x.how} ${x.where} ${x.group ?? ''}`, words: x.words, weight: 0.8, keys: x.keys }))
    .filter((x) => !twin(x))
    // And where an entry has all the words of its label, that comes first.
    .map((x) => (x.label.length && book.some((b) => x.full.every((w) => b.full.includes(w))) ? { ...x, whole: [], weight: 0.5 } : x));
};
// So a line of a menu is explained by the entry of what it does.
export const entryFor = (label, keys) => (keys && twins(ofBook())({ ...read(null, { label }), keys })?.item()) || null;
// An entry, or what is found with none, by its id. That of a command is its label.
export const itemOf = (id) => help.get(id) ?? [...said().values()].find((x) => x.id === id) ?? null;

// What is asked, without the “how do I” or the “I want to” that may stand before it.
export const bareAsk = (text) => text.replace(/^(\s*(how (do|can|could|should) (i|we|you)|how to|i (want|need|would like|am trying) to|i[’']d like to|i[’']m trying to|(can|could) you|please|(show|tell) me how|help me( to)?)\b)+/i, '').trim();
// Best first, or nothing. A word counts for more the fewer things have it, and a thing that
// has all of the words, or those that say the most, comes before one that has some. The word that is still being typed is
// also the beginning of one. What is typed whole is the thing of that label, and then what has it in its label or as
// another word for it: fade is Fade a clip before it is Age, which has it as another word.
function find(text, limit = 8) {
  const asked = bareAsk(text), whole = bare(asked).join(' '), last = /[\p{L}\p{N}]$/u.test(asked) ? bare(asked).at(-1) : '';
  const want = [...new Set(stems(asked))], list = [...ofBook(), ...outside()]; if (!whole) return [];
  const found = list.map((x) => ({ x, score: 0, hits: 0 })); let sum = 0;
  for (const w of want) {
    const typed = last && stem(last) === w, many = list.filter((x) => x.has.has(w)).length || 1, rare = Math.log(1 + list.length / many); sum += rare;
    for (const f of found) {
      let n = f.x.has.get(w) ?? 0;
      if (!n && (w.length > 3 || (typed && last.length > 1))) for (const [k, v] of f.x.has) if (k.startsWith(w) || (typed && (k.startsWith(last) || (k.length > 2 && last.startsWith(k) && last.length - k.length < 4)))) n = Math.max(n, v / 2);
      if (n) { f.score += n * rare; f.hits += rare; }
    }
  }
  for (const f of found) {
    const { label, weight } = f.x, fit = label.length ? label.filter((w) => want.includes(w)).length / label.length : 0;
    f.score *= (f.hits / (sum || 1)) ** 2 * (1 + fit) * weight;
    const at = f.x.whole.indexOf(whole); f.score += (at === 0 ? 2e6 : at > 0 || (want.length && want.every((w) => label.includes(w))) ? 1e6 : 0) * Math.min(1, weight);
  }
  return found.filter((f) => f.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map((f) => f.x.item());
}

// What the person has done, by the id of each entry: how often with the pointer, whether
// by its key, and how often and when the key was told. It is only counted here, and kept
// only where the app gives it a name (`keep` on `pro-help`): then `store` is that place.
// The browser may refuse to keep it, and then it is known by that name until the page goes.
let store = null, name = '', refused = false;
const here = {};
export const keepIn = (place, as = '') => { if (as !== name) refused = false; store = place; name = as; };
const counts = () => ({ did: {}, looked: [], ...((!refused && store?.get()) || here[name]) });
const save = (c) => { here[name] = c; refused = store?.set(c) === false; };
const change = (id, fn) => { const c = counts(); fn(c.did[id] ??= {}, c); save(c); };
export function learn(id, by = '') { if (all().has(id)) change(id, (x) => { x.n = (x.n ?? 0) + 1; if (by === 'key') x.key = 1; else if (by === 'pointer') x.by = (x.by ?? 0) + 1; }); }
// Its key is told after three presses with the pointer, once a day and three times ever, and
// not to who has used it. Where nothing is kept that is no promise to make, so it is not told.
// A time that lies ahead is of a clock that was wrong, and is as long ago as it seems to be.
export function untold(id) {
  const e = store && !refused && entryOf(id), x = e?.keys && counts().did[id];
  return x && !x.key && x.by >= 3 && (x.told ?? 0) < 3 && Math.abs(Date.now() - (x.at ?? 0)) >= DAY ? plain(e) : null;
}
export const told = (id) => change(id, (x) => { x.told = (x.told ?? 0) + 1; x.at = Date.now(); });
export const looked = (id) => { const c = counts(); c.looked = [id, ...c.looked.filter((k) => k !== id)].slice(0, 3); save(c); };
export const lookedUp = () => counts().looked.map(itemOf).filter(Boolean);
// The entries whose key was pressed, for what is counted.
export const pressedKey = (e) => [...all().values()].filter((x) => x.keys && isKeys(e, keysOf(x.keys))).map((x) => x.id);
// How often ⌥ was held until the card was there: after three times it is known.
export const known = (more = 0) => { const c = counts(); if (more && !(c.held >= 3)) { c.held = (c.held ?? 0) + more; save(c); } return c.held >= 3; };

// The words of an entry keep to a few rules, so that all of an app reads as one.
const KEYS = /\b(Command|Cmd|Ctrl|Control|Option|Alt|Shift)\b(?=\s*[-+ ]\s*([A-Z0-9]\b|(Command|Cmd|Ctrl|Control|Option|Alt|Shift|click|drag|wheel|scroll)\b))|\b([Pp]ress|[Hh]old|[Hh]olding)( down)?( the)? (Command|Cmd|Ctrl|Control|Option|Alt|Shift|cmd|ctrl|alt|shift)\b/;
const rules = [
  ['label', (t) => !t, 'has no label'], ['label', (t) => t.trim().split(/\s+/).length > 4, 'has a label of more than four words'], ['label', (t) => /\.$/.test(t.trim()), 'has a label with a full stop'],
  ['how', (t, e) => !t && !e.whole, 'does not say what it does'], ['how', (t) => (t.match(/[.!?](?=\s|$)/g) ?? []).length + (/[.!?]\s*$/.test(t) || !t ? 0 : 1) > 3, 'takes more than three sentences to say how'],
  ...['how', 'after', 'first', 'where'].flatMap((k) => [[k, (t) => /\b(simply|just)\b/i.test(t), 'says “simply” or “just”'], [k, (t) => KEYS.test(t), 'writes a key out in words: write its sign, as ⌘Z, or {command}']]),
  ['picture', (t) => t && !address(t) && !Object.hasOwn(pictures, t), 'names a picture that nobody drew'],
];
export const checkWords = () => [...all().values()].flatMap((e) => [
  ...[...FIELDS, 'words'].filter((k) => ![k === 'words' ? e.own[k] ?? [] : e.own[k]].flat().every(isText)).map((k) => ({ id: e.id, breaks: `has ${k === 'words' ? 'words that are' : `a ${k} that is`} not text`, text: String(e.own[k]) })),
  ...(e.own.open == null || typeof e.own.open === 'function' ? [] : [{ id: e.id, breaks: 'has an open that is not a function', text: String(e.own.open) }]),
  ...rules.filter(([k, bad]) => isText(e.own[k]) && bad(e[k], e)).map(([k, , breaks]) => ({ id: e.id, breaks, text: e[k] })),
  ...Object.keys(e.own).filter((k) => !FIELDS.includes(k) && !['words', 'parts', 'open'].includes(k)).map((k) => ({ id: e.id, breaks: `says “${k}”, which no entry has`, text: String(e.own[k]) })),
]);

const missing = (what, fn) => { let said = false; return () => { if (!said) console.warn(`pro-ui: help.${what}() needs the elements of the help, which are in parts/frame.js`); said = true; return fn(); }; };
export const help = {
  // Adds a book, or a part of one. What comes back takes it out again.
  add(book) { books.push(book); table = null; return () => { const i = books.indexOf(book); if (i >= 0) books.splice(i, 1); table = null; }; },
  get: (id) => (all().has(id) ? plain(all().get(id)) : null),
  all: () => [...all().values()].map(plain),
  find,
  used: (id) => learn(id),
  // What was never tried, in the order of the book. A thing is tried with any of its parts.
  unused: (limit = Infinity) => { const { did } = counts(), done = new Set(Object.keys(did).filter((k) => did[k].n).map((k) => k.split('.')[0])); return [...all().values()].filter((e) => e.label && !e.whole && !done.has(e.id) && !did[e.id]?.n).slice(0, limit).map(plain); },
  forget() { save({}); },
  picture(word, { draw, says = '' }) { pictures[word] = { draw, says }; },
  // These need the elements of the help, and those put them here. Until then each says so, once.
  check: missing('check', checkWords), show: missing('show', async () => null), ask: missing('ask', () => {}),
};
