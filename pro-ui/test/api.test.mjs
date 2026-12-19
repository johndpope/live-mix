// What api.mjs says of the elements is compared with the elements: with their classes, with their
// source, and with one of each on a page. A new member, word, slot or event that no list names
// fails here, and so does one that is named and is gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { bases, shared, elements as api } from '../api.mjs';
import { facts, kebab, listOf, nameIn, PARTS } from '../facts.mjs';
import { onPage } from './tools.mjs';
const LIB = new URL(`../${process.env.LIB ?? 'dist/pro-ui.js'}`, import.meta.url);
const ui = await import(LIB), all = facts(ui), of = new Map(all.map((e) => [e.tag, e]));
const none = (list) => assert.deepEqual([...new Set(list)], []), here = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const t = onPage();

// ---- The source, a file at a time and a class at a time
const FILES = Object.fromEntries(['elements', 'core'].flatMap((d) => readdirSync(new URL(`../src/${d}`, import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => [`${d}/${f}`, here(`../src/${d}/${f}`)])));
const bare = (text) => text.replace(/^\s*\/\/.*$/gm, '').replace(/ \/\/ .*$/gm, '');
const definedIn = (text) => [...text.matchAll(/\b(\w+)\.define\('(pro-[\w-]+)'\)/g)].map(([, name, tag]) => ({ name, tag }));
const fileOf = Object.fromEntries(Object.entries(FILES).flatMap(([f, text]) => definedIn(text).map((d) => [d.tag, f])));
const classOf = (tag) => { const text = bare(FILES[fileOf[tag]]), at = text.search(new RegExp(`^(export )?class ${of.get(tag).name}\\b`, 'm')), rest = text.slice(at); return rest.slice(0, rest.search(/^\}/m)); };
// What a file has with what it brings in, but for other elements: a file with one speaks for itself.
const withHelpers = (file, seen = new Set()) => {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const [, , from] of FILES[file].matchAll(/^(import|export)[^']*from '(\.[^']+)'/gm)) { const f = new URL(from, `file:///${file}`).pathname.slice(1); if (FILES[f] && f.startsWith('elements/') && !definedIn(FILES[f]).length) withHelpers(f, seen); }
  return seen;
};
const speaks = Object.fromEntries(all.map((e) => [e.tag, withHelpers(fileOf[e.tag])]));

test('each element is in the data, and nothing else is', () => {
  assert.deepEqual(Object.keys(api).sort(), Object.keys(ui.names).sort());
  assert.deepEqual(Object.keys(fileOf).sort(), Object.keys(ui.names).sort());
});

// ---- Members
const chain = (C) => { const out = []; for (let P = C; P && P !== Function.prototype && P !== Object && P.prototype; P = Object.getPrototypeOf(P)) { if (P.name === '' || P === globalThis.HTMLElement) break; out.push(P); } return out; };
const BUILTIN = ['constructor', 'length', 'name', 'prototype', 'observedAttributes'];
const own = (d) => Object.keys(d.own ?? {}).map(nameIn);
test('every member of an element is named, as one for an app or as one from inside', () => {
  const bad = [];
  for (const e of all) {
    const known = new Set([...e.attributes, ...e.properties, ...e.methods].map((x) => x.name).concat(e.inside, Object.keys(bases.ProElement.statics).map((s) => nameIn(`static ${s}`)), own(bases.ProElement), BUILTIN));
    for (const P of chain(e.C)) for (const k of [...Object.getOwnPropertyNames(P.prototype), ...Object.getOwnPropertyNames(P)]) if (!known.has(k)) bad.push(`${e.tag}: ${k}`);
    // A field is on no prototype, so it is read from the source.
    for (const [, k] of classOf(e.tag).matchAll(/^ {2}(?!static|get |set |async )([$a-z]\w*)( =|;)/gm)) if (!known.has(k)) bad.push(`${e.tag}: the field ${k}`);
  }
  none(bad);
});
test('what is named is there, on one of each on a page', async () => {
  const named = all.map((e) => ({ tag: e.tag, members: [...e.properties.map((p) => [p.name, 'property']), ...e.methods.map((m) => [m.name, m.line.startsWith('static') ? 'static' : 'method']), ...listOf(api[e.tag].inside).filter((k) => !k.startsWith('slot-')).map((k) => [k, 'inside'])] }));
  const missing = await t.run((list) => list.flatMap(({ tag, members }) => {
    const el = document.createElement(tag), C = window.ui.names[tag]; document.querySelector('#at').append(el);
    const bad = members.filter(([k, how]) => { try { return how === 'static' ? typeof C[k] !== 'function' : how === 'method' ? el[k] !== null && typeof el[k] !== 'function' : !(k in el) && !(k in C); } catch { return false; } }).map(([k, how]) => [tag, how, k]);
    el.remove(); return bad;
  }), named);
  // What an app may set, or what is there only while it is open, is read in the source.
  none(missing.filter(([tag, , k]) => !new RegExp(`this\\.${k}\\b`).test(classOf(tag))).map(([tag, how, k]) => `${tag}: no ${how} ${k}`));
});
test('no member stands in two lists, and none says again what all say', () => {
  const bad = [];
  for (const [tag, d] of Object.entries(api)) {
    const lists = [Object.keys(d.attributes ?? {}), Object.keys(d.properties ?? {}), [...new Set(Object.keys(d.methods ?? {}).map(nameIn))], listOf(d.inside)].flat();
    for (const k of lists) if (lists.filter((x) => x === k).length > 1) bad.push(`${tag}: ${k} twice`);
    for (const [k, v] of Object.entries(d.attributes ?? {})) { if (v === shared.attributes[k]) bad.push(`${tag}: ${k} says what shared says`); if (!(k in ui.names[tag].props)) bad.push(`${tag}: no attribute ${k}`); }
  }
  none(bad);
});
test('every attribute, property, method and event has its sentence', () => none(all.flatMap((e) => [...e.attributes, ...e.properties, ...e.methods, ...e.events].filter((x) => !x.text).map((x) => `${e.tag}: ${x.name}`)).concat(all.filter((e) => !e.says).map((e) => e.tag))));

// ---- Words
test('the words of an attribute are those that its element knows', () => {
  const bad = [];
  for (const e of all) {
    const text = classOf(e.tag);
    for (const a of e.attributes) {
      if (a.given === 'words' && a.initial && !a.open && !a.words.includes(a.initial)) bad.push(`${e.tag}: ${a.name} begins as ${a.initial}`);
      if (a.given !== 'words' || a.open) continue;
      const css = [...text.matchAll(new RegExp(`:host\\([^)]*?\\[${a.attribute}="?([\\w-]+)"?\\]`, 'g'))], js = [...text.matchAll(new RegExp(`this\\.${a.name} [!=]== '([^']+)'`, 'g'))], many = [...text.matchAll(new RegExp(`\\[([^\\[\\]]+)\\]\\.includes\\(this\\.${a.name}\\)`, 'g'))].flatMap(([, l]) => [...l.matchAll(/'([^']+)'/g)]);
      for (const [, word] of [...css, ...js, ...many]) if (!a.words.includes(word)) bad.push(`${e.tag}: ${a.name}="${word}"`);
    }
  }
  none(bad);
});
test('an attribute that is yes or no holds words only where its type says so', () => {
  none(all.flatMap((e) => e.attributes.filter((a) => typeof a.initial === 'boolean' && /string/.test(a.type)).filter((a) => { const P = Object.getOwnPropertyDescriptor(chain(e.C).find((c) => Object.hasOwn(c.prototype, a.name))?.prototype ?? {}, a.name); return !P?.set; }).map((a) => `${e.tag}: ${a.name}`)));
});

// ---- Slots
test('every slot is named, and each that is named is there', () => {
  const bad = [], plain = (text) => text.replace(/\$\{(?:[^{}`]|`[^`]*`|\{[^{}]*\})*\}/g, ''), slotsIn = (text) => [...plain(text).matchAll(/<slot(?=[ >])([^>]*)>/g)].map(([, rest]) => /name="([\w-]+)"/.exec(rest)?.[1] ?? 'default');
  const named = (e) => [...e.slots.map(([n]) => n), ...e.inside.filter((k) => k.startsWith('slot-')).map((k) => k.slice(5))];
  for (const e of all) for (const s of slotsIn(classOf(e.tag))) if (!named(e).includes(s)) bad.push(`${e.tag}: the slot ${s} is not named`);
  // What a file makes outside its classes is of one of its elements.
  for (const [file, text] of Object.entries(FILES)) { const who = all.filter((e) => speaks[e.tag].has(file)); if (who.length) for (const s of slotsIn(bare(text))) if (!who.some((e) => named(e).includes(s) || (s === 'in' && file === 'elements/press.js'))) bad.push(`${file}: the slot ${s} is not named`); }
  for (const e of all) {
    const text = chain(e.C).map((P) => all.find((x) => x.C === P)).filter(Boolean).map((x) => bare(FILES[fileOf[x.tag]])).join('\n') + [...speaks[e.tag]].map((f) => bare(FILES[f])).join('\n');
    // An element may also read what stands in it, and draw it itself.
    for (const s of named(e)) if (!(s === 'default' ? /<slot[ >]|this\.(children|childNodes|textContent|querySelector)|choices\(this\b/ : new RegExp(`['"= ]${s}['"\\]]`)).test(text)) bad.push(`${e.tag}: no slot ${s}`);
  }
  none(bad);
});

// ---- Events
// The parts of an object or of the arguments of a call, at its own level: `a, b: { c }` is two.
const split = (text) => { const out = ['']; let deep = 0, quote = ''; for (const [i, c] of [...text].entries()) { if (quote) { if (c === quote && text[i - 1] !== '\\') quote = ''; } else if ('\'"`'.includes(c)) quote = c; else if ('([{'.includes(c)) deep++; else if (')]}'.includes(c)) { if (!deep) break; deep--; } if (c === ',' && !deep && !quote) out.push(''); else out[out.length - 1] += c; } return out.map((x) => x.trim()).filter(Boolean); };
const keysOf = (literal) => (literal?.startsWith('{') ? split(literal.slice(1)).flatMap((p) => (p.startsWith('...') ? (p.includes('{') ? split(p.slice(p.indexOf('{') + 1)) : []) : [p])).map((p) => /^\[?['"]?([\w-]+)['"]?\]?\s*(:|$)/.exec(p)).filter((m) => m && !m[0].startsWith('[')).map((m) => m[1]) : []);
const emits = (text) => [...bare(text).matchAll(/\.emit\(/g)].flatMap((m) => { const [type, detail] = split(bare(text).slice(m.index + m[0].length)); return [...(type ?? '').matchAll(/'([a-z][a-z-]*)'/g)].map(([, name]) => ({ name, keys: keysOf(detail) })); });
const helpers = here('../helpers.d.ts'), shape = (name) => new RegExp(`^export (?:interface ${name}\\b[^{]*|type ${name}\\b[^=]*= )(\\{[^]*?\\})`, 'm').exec(helpers)?.[1] ?? '';
const declared = (detail) => new Set([detail, ...[...detail.matchAll(/\b[A-Z]\w+/g)].map(([n]) => shape(n))].flatMap((text) => [...text.matchAll(/(?:^|[{;,\n]\s*)(?:readonly )?([\w]+)\??\s*[:(]/g)].map(([, k]) => k)));
test('every event that an element tells is named, with all that its detail holds', () => {
  const bad = [];
  for (const [file, text] of Object.entries(FILES)) {
    const who = all.filter((e) => speaks[e.tag].has(file)); if (!who.length) continue;
    for (const { name, keys } of emits(text)) {
      // A timeline and a list tell some of what stands in them, so any element may be the one.
      const mine = who.flatMap((e) => e.events.filter((x) => x.name === name)), one = mine.length ? mine : all.flatMap((e) => e.events.filter((x) => x.name === name));
      if (!one.length) bad.push(`${file}: ${name}`); else for (const k of keys) if (!one.some((x) => declared(x.detail).has(k))) bad.push(`${file}: ${name} { ${k} }`);
    }
  }
  none(bad);
});
test('every event that is named is told somewhere by its element', () => {
  const told = new Set(Object.values(FILES).flatMap((text) => emits(text).map((x) => x.name)));
  none(all.flatMap((e) => e.events.filter((x) => !told.has(x.name) && ![...speaks[e.tag]].some((f) => FILES[f].includes(`'${x.name}'`))).map((x) => `${e.tag}: ${x.name}`)));
});

test('what a hand takes tells `grab` and `release`, and what may be off tells `refused`', () => {
  none(all.flatMap((e) => { const text = classOf(e.tag), has = (n) => e.events.some((x) => x.name === n); return [/for: this\b|this\.(take|begin)\(\)/.test(text) && !(has('grab') && has('release')) && `${e.tag}: grab`, /this\.refuses\(\)|this\.emit\('refused'/.test(text) && !has('refused') && `${e.tag}: refused`].filter(Boolean); }));
});

// ---- Examples
test('every example works on a page, and says nothing that an element does not know', async () => {
  const bad = [];
  for (const e of all) for (const html of [e.example, ...e.examples.map((x) => (Array.isArray(x) ? x[1] : x))]) {
    if (!html) { bad.push(`${e.tag}: no example`); continue; }
    t.errors.length = 0; await t.put(html); await t.wait(30);
    for (const m of t.errors) bad.push(`${e.tag}: ${m}`);
    const used = await t.run(() => [...document.querySelectorAll('#at *')].filter((el) => el.localName.startsWith('pro-')).map((el) => ({ tag: el.localName, known: Boolean(customElements.get(el.localName)), slot: el.getAttribute('slot'), up: el.parentElement.localName, has: el.getAttributeNames().map((n) => [n, el.getAttribute(n)]) })));
    if (!used.some((u) => u.tag === e.tag)) bad.push(`${e.tag}: it is not in its example`);
    for (const u of used) {
      const f = of.get(u.tag); if (!u.known || !f) { bad.push(`${e.tag}: no element ${u.tag}`); continue; }
      const up = of.get(u.up)?.on ?? [];
      for (const [n, v] of u.has) {
        const a = f.attributes.find((x) => x.attribute === n);
        if (a) { if (a.given === 'words' && v && !a.open && !a.words.includes(v)) bad.push(`${e.tag}: ${u.tag} ${n}="${v}"`); if (a.given === 'number' && v && Number.isNaN(Number(v))) bad.push(`${e.tag}: ${u.tag} ${n}="${v}" is no number`); } else if (!/^(id|class|slot|tabindex|title|hidden|style|role|open|held|focused|selected|draggable|popover|inert|dir|lang|state|aria-.+|data-.+)$/.test(n) && !up.length) bad.push(`${e.tag}: ${u.tag} knows no ${n}`);
      }
      if (u.slot && of.get(u.up) && !of.get(u.up).slots.some(([s]) => s === u.slot) && !of.get(u.up).inside.includes(`slot-${u.slot}`)) bad.push(`${e.tag}: ${u.up} has no slot ${u.slot}`);
    }
  }
  none(bad);
});

// ---- What a part gives
const typed = here(new URL('./pro-ui.d.ts', LIB)), isTyped = (n) => new RegExp(`^export (?:declare )?(?:class|function|const|let) ${n}\\b`, 'm').test(typed);
test('every part gives what its file names, and all of it has a type', async () => {
  const bad = [], given = new Set(Object.values(PARTS).flat());
  for (const [part, names] of Object.entries(PARTS)) {
    const text = here(`../src/parts/${part}.js`); if (/\*/.test(bare(text))) bad.push(`${part}: a star`);
    for (const n of names) { if (!(n in ui)) bad.push(`${part}: ${n} is not in the whole`); if (!isTyped(n)) bad.push(`${part}: ${n} has no type`); }
    const said = here(new URL(`./parts/${part}.d.ts`, LIB)); for (const n of names) if (!new RegExp(`\\b${n}\\b`).test(said)) bad.push(`${part}.d.ts: no ${n}`);
  }
  for (const n of Object.keys(ui)) if (!given.has(n)) bad.push(`${n} is in the whole and in no part`);
  for (const e of all) if (!e.part) bad.push(`${e.tag}: ${e.name} is in no part`);
  none(bad);
});
test('what an app gets is this and no more', () => {
  const extra = Object.keys(ui).filter((n) => !all.some((e) => e.name === n)).sort();
  assert.deepEqual(extra, listOf(`ProElement ProKeys ProUndoStack ValueElement about beatsOf canvas carry contrast controlled drag drawPeaks dropZone eased edgeScroll esc float followTextSize
    gridOf help hold icon iconNames inScale inkFor inkOn isBlack keepOver letGo named names noteName onFrame pageKeys peaks pinch putIn rank read readColour readout registerIcons rename response roving say setHtml setKeys sheet spell takeOut
    ticks timeOf timecode tint tips transfer wave wheel zoom`).sort());
});
test('what stands in the types and is no kind of thing is really given', () => none([...typed.matchAll(/^export (?:declare )?(?:class|function|const|let) (\w+)/gm)].map(([, n]) => n).filter((n) => !(n in ui))));
test('what an app places things over a timeline with is in its types and on its page, with what it takes and gives', () => {
  const of = (text, from, to) => { const a = text.indexOf(from); assert.ok(a >= 0, from); return text.slice(a, text.indexOf(to, a)); }, type = of(typed, 'class ProTimeline ', '\n}'), sheet = of(here('../docs/elements/time.md'), '\n## pro-timeline', '\n## pro-lane');
  const want = ['measure(): void', 'zoomTo(zoom: number, left?: number): void', 'zoomBy(by: number, x?: number | null, dx?: number): void', 'at(x: number): number', 'x(time: number): number', 'frame(time: number): number', "reveal(time?: number, how?: 'nearest' | 'middle'): void", 'scrollFrom(time: number): void', 'fit(from?: number, to?: number): void'];
  none(want.filter((w) => !type.includes(`\n  ${w};`) || !sheet.replaceAll('\\|', '|').includes(`\`${w}\``)));
  assert.match(type, /\n {2}view: TimelineView \| undefined;/); assert.match(sheet, /\n\| `view` \|/); assert.match(typed, /export interface TimelineView \{ head: number; wide: number; tall: number/);
});
test('the types were made from this source', () => { for (const e of all) for (const a of e.attributes) assert.ok(typed.includes(`${kebab(a.name)}`), `${e.tag} ${a.name}: run the build`); assert.ok(existsSync(new URL('./react.d.ts', LIB))); });
