// What is known of every element, put together from the elements themselves and from api.mjs.
// types.mjs writes the types of it, pages.mjs the pages of docs/elements, and a test looks
// whether all of it is so.
import { readFileSync } from 'node:fs';
import { shared, bases, elements as api } from './api.mjs';

export const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
export const listOf = (text) => (text ?? '').split(/\s+/).filter(Boolean);
// The name in `static ask(what: Question): …`, `get handled(): …` and `build?(): void`.
export const nameIn = (line) => /^(?:(?:static|get|readonly) )*([$\w]+)/.exec(line)[1];
// What each part gives, as src/parts names it: { numbers: ['ProKnob', …], … }.
export const PARTS = Object.fromEntries(['core', 'numbers', 'press', 'time', 'music', 'picture', 'frame'].map((p) => [p, [...readFileSync(new URL(`src/parts/${p}.js`, import.meta.url), 'utf8').matchAll(/^export \{([^}]+)\}/gm)].flatMap(([, names]) => names.split(',').map((n) => n.trim()))]));
// A yes or no that may also be the words for it, on every element.
const WORDED = ['busy', 'missing'];
const text = (v) => (Array.isArray(v) ? v[1] : v), type = (v) => (Array.isArray(v) ? v[0] : null);
const quoted = (w) => `'${w}'`;

// A word or two that an attribute takes, and what that is in TypeScript.
function kindOf(name, initial, said) {
  const kind = initial === null ? 'number' : typeof initial, none = initial === null ? ' | null' : '';
  if (said?.startsWith('=')) return { type: said.slice(1).trim(), given: 'text' };
  if (said?.startsWith('of:')) return { type: 'string', given: 'text', some: listOf(said.slice(3)) };
  if (said) { const words = said.split('|').map((w) => w.trim()), open = words.includes('…'), names = words.filter((w) => w !== '…'), all = initial === '' || !names.includes(initial) ? [initial, ...names] : names; return { type: `${[...new Set(all)].filter((w) => w || !open).map(quoted).join(' | ')}${open ? ' | (string & {})' : ''}`, given: 'words', words: names, open }; }
  if (kind === 'boolean' && WORDED.includes(name)) return { type: 'boolean | string', given: 'text' };
  return { type: kind + none, given: kind };
}

// An attribute, by its name, what it is at first and what is said of it.
export function describe(name, initial, says) {
  const it = says[name] ?? shared.attributes[name];
  return { name, attribute: kebab(name), initial, ...kindOf(name, initial, type(it)), ...(name === 'color' && { type: 'string | number' }), text: text(it) ?? '' };
}

// The classes above one that say something of their own, the nearest first.
function above(ui, C, tagOf) {
  const all = [];
  for (let P = Object.getPrototypeOf(C); P && P !== Function.prototype; P = Object.getPrototypeOf(P)) {
    const d = P === ui.ProElement ? bases.ProElement : P === ui.ValueElement ? bases.ValueElement : api[tagOf.get(P)];
    if (d) all.push({ C: P, d, name: P.name, tag: tagOf.get(P) });
  }
  return all;
}

export function facts(ui) {
  const tagOf = new Map(Object.entries(ui.names).map(([tag, C]) => [C, tag])), partOf = (C) => Object.keys(PARTS).find((p) => PARTS[p].includes(C.name));
  const accessor = (C, key) => { for (let P = C.prototype; P && P !== Object.prototype; P = Object.getPrototypeOf(P)) { const d = Object.getOwnPropertyDescriptor(P, key); if (d) return d; } return null; };
  return Object.entries(ui.names).map(([tag, C]) => {
    const d = api[tag] ?? {}, ups = above(ui, C, tagOf), base = ups[0], generic = d.generic, V = generic ? 'V' : 'number';
    // `V` is what a control of numbers holds: one number, and in a slider also two.
    const own = (s) => s?.replace(/\bV\b/g, V);
    const gather = (key) => Object.assign({}, ...[...ups].reverse().filter((u) => key !== 'events' || u.C !== ui.ProElement).map((u) => u.d[key]), d[key]);
    const says = gather('attributes'), attributes = Object.entries(C.props).map(([name, initial]) => {
      const a = describe(name, initial, says), mine = name in (d.attributes ?? {}), above = name in (base.C.props ?? {});
      return { ...a, type: own(a.type), mine, above, inherited: above && !mine && base.C.props[name] === initial };
    });
    const properties = Object.entries(gather('properties')).map(([name, [t, what]]) => { const a = accessor(C, name); return { name, type: own(t), text: what, readonly: Boolean(a && a.get && !a.set), inherited: !(name in (d.properties ?? {})) }; });
    const methods = Object.entries(gather('methods')).map(([line, what]) => ({ name: nameIn(line), line: own(line), text: what, inherited: !(line in (d.methods ?? {})) }))
      // `restore` is every element's, and a nearer one says more.
      .filter((m, i, all) => m.name === 'ask' || all.findLastIndex((x) => x.name === m.name) === i);
    const events = Object.entries(gather('events')).map(([name, e]) => ({ name, detail: own(Array.isArray(e) ? e[0] : e) ?? 'null', text: (Array.isArray(e) ? e[1] : null) ?? shared.events[name]?.[0] ?? '' }));
    return {
      tag, C, name: C.name, part: partOf(C), base: d.base ?? base.name, generic, says: d.says ?? C.says, help: C.help, words: C.words ?? [], example: d.example, examples: d.examples ?? [],
      attributes, properties, methods, events, slots: Object.entries({ ...gather('slots') }), on: Object.entries({ ...gather('on') }), inside: [...new Set([...listOf(d.inside), ...ups.flatMap((u) => [...listOf(u.d.inside), ...Object.keys(u.d.own ?? {}).map(nameIn)])])],
    };
  });
}
export { bases };
