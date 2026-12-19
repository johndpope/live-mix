// Writes docs/elements from what the elements say of themselves, from api.mjs, and from the notes
// written by hand in docs/notes, one file a part. It also brings the sizes and the lists of
// elements in README.md up to date. The build runs it, and a test fails when a page is behind.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { elements as order, bases } from './api.mjs';
import { describe, facts, PARTS } from './facts.mjs';
const here = (path) => new URL(path, import.meta.url), text = (path) => readFileSync(here(path), 'utf8');
export const TITLES = {
  numbers: ['Numbers', 'What holds a number, or two of them.'], press: ['Press', 'What is pressed, chosen and written.'], time: ['Time', 'A timeline and what lies on it.'],
  music: ['Music', 'What a sound is played and shaped with.'], picture: ['Picture', 'What stands on a picture, and what a recording is looked at and cut with.'], frame: ['Frame', 'What an app stands in, and how it speaks to a person. The help is in it too.'],
};

// ---- How things are written
const cell = (s) => String(s).replaceAll('|', '\\|').replaceAll('\n', ' '), code = (s) => `\`${s}\``;
const table = (heads, rows) => (rows.length ? `| ${heads.join(' | ')} |\n|${heads.map(() => ' --- |').join('')}\n${rows.map((r) => `| ${r.map(cell).join(' | ')} |`).join('\n')}\n` : '');
const and = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0] ?? '');
const takes = (a) => (a.given === 'words' ? `${a.words.map(code).join(', ')}${a.open ? ' or another' : ''}` : a.some ? `some of ${a.some.map(code).join(', ')}` : a.type === 'boolean' ? 'yes or no' : a.type === 'boolean | string' ? 'yes, or the words for it' : a.type === 'string' ? 'words' : a.given === 'number' || a.type === 'number' ? 'a number' : /^number \| string/.test(a.type) || a.type === 'string | number' ? 'a number or words' : a.type === 'V' ? 'a number, or two with `low` and `high`' : code(a.type));
const first = (a) => (a.initial === true ? 'yes' : a.initial === '' || a.initial === false || a.initial === null ? '' : Math.abs(a.initial) === Infinity ? 'no end' : code(a.initial));
const attributes = (list) => table(['Attribute', 'Takes', 'At first', 'What it does'], list.map((a) => [code(a.attribute), a.name === 'color' ? '1 to 8, or a CSS colour' : takes(a), first(a), a.text]));
const properties = (list) => table(['Property', 'Type', 'What it holds'], list.map((p) => [code(p.name), code(p.type), `${p.text}${p.readonly ? ' Only to read.' : ''}`]));
const methods = (list) => table(['Method', 'What it does'], list.map((m) => [code(m.line), m.text]));
const events = (list) => table(['Event', '`detail`', 'When'], list.map((e) => [code(e.name), e.detail === 'null' ? 'none' : code(e.detail), e.text]));
// Markup with each child on a line of its own, where it is long.
const VOID = /^<(hr|img|input|br|source)\b/;
export const markup = (html) => {
  if (html.includes('\n') || html.length < 90) return html;
  const parts = html.match(/<[^>]+>|[^<]+/g), out = []; let deep = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i], open = /^<[^/]/.test(p) && !VOID.test(p);
    if (p.startsWith('</')) { deep--; out.push(`${'  '.repeat(deep)}${p}`); continue; }
    // One that holds nothing or only words stays on its line.
    const end = open ? parts.findIndex((x, j) => j > i && x.startsWith('</')) : i;
    if (open && end - i <= 2 && (end === i + 1 || !parts[i + 1].startsWith('<'))) { out.push(`${'  '.repeat(deep)}${parts.slice(i, end + 1).join('')}`); i = end; continue; }
    out.push(`${'  '.repeat(deep)}${p}`); if (open) deep++;
  }
  return out.join('\n');
};
const block = (kind, source) => `\`\`\`${kind}\n${source}\n\`\`\`\n`;
const join = (...parts) => `${parts.filter(Boolean).map((p) => p.trimEnd()).join('\n\n')}\n`;
const link = (e, from) => `[${code(e.tag)}](${e.part === from ? '' : `${e.part}.md`}#${e.tag})`;

// ---- What is written by hand: what stands before the first heading is of the whole part.
const notesOf = (part) => { const file = `docs/notes/${part}.md`; if (!existsSync(here(file))) return { '': '' }; const [head, ...rest] = `\n${text(file)}`.split(/\n## /); return { '': head.replace(/^\s*<!--[^]*?-->/, '').trim(), ...Object.fromEntries(rest.map((s) => { const [name, ...lines] = s.split('\n'); return [name.trim(), lines.join('\n').trim()]; })) }; };
// The names of the buttons in it that the help of an app can speak of, as docs/help.md has them.
const partsFor = () => Object.fromEntries(text('docs/help.md').split('\n').filter((l) => /^\| `pro-/.test(l)).flatMap((l) => { const [, who, names] = l.split(/(?<!\\)\|/); return [...who.matchAll(/`(pro-[\w-]+)`/g)].map(([, tag]) => [tag, names.trim()]); }));

function gestures(e, ui) {
  const commands = globalThis[Symbol.for('pro-ui')].commands, keys = (s) => s.replace(/\{([^{}]+)\}/g, (all, name) => (commands[name] ? ui.spell(commands[name].keys, true) : /keys$/i.test(name) ? `Its \`${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}\`` : all));
  const rows = (list) => (list ?? []).map(([how, what, when]) => [keys(how), `${keys(what)}${when ? ' (not always there)' : ''}`]), { mouse, finger } = e.help ?? {};
  return mouse || finger ? table(['With a mouse and keys', 'What happens'], [...rows(mouse), ...(finger ? [['**With a finger**', ''], ...rows(finger)] : [])]) : '';
}

const HOLDS = { ValueElement: 'It has all that [a control of a number](numbers.md#every-number) has' };
function element(e, all, notes, parts, ui) {
  const up = all.find((x) => x.name === e.base), whose = HOLDS[e.base] ?? (up && `It has all that ${link(up, e.part)} has`), own = order[e.tag].events ?? {};
  const more = e.attributes.filter((a) => a.inherited).map((a) => code(a.attribute)), told = e.events.filter((x) => whose && !(x.name in own)).map((x) => code(x.name));
  // What only begins otherwise than there is no line of its own.
  const other = e.attributes.filter((a) => a.above && !a.mine && !a.inherited), begins = other.length ? ` Here ${and(other.map((a) => `${code(a.attribute)} is ${first(a) || 'empty'}`))} at first.` : '';
  const rest = whose && `${whose}: ${and([...more, ...other.map((a) => code(a.attribute))])}${told.length ? `, and the events ${and(told)}` : ''}.${begins}`;
  return join(
    `## ${e.tag}`, e.says, block('html', markup(e.example)), ...e.examples.map((x) => block('html', markup(x))), notes[e.tag],
    attributes(e.attributes.filter((a) => !a.inherited && !other.includes(a))), rest,
    ...e.on.map(([who, says]) => table([/^any/.test(who) ? `On ${who} of it` : `On ${/^[aeiou]/.test(who) ? 'an' : 'a'} \`${who}\` in it`, 'What it does'], Object.entries(says).map(([n, what]) => [code(n), what]))),
    properties(e.properties.filter((p) => !p.inherited)), methods(e.methods.filter((m) => !m.inherited)), events(e.events.filter((x) => !whose || x.name in own)),
    table(['Slot', 'What stands there'], e.slots.map(([n, what]) => [n === 'default' ? 'none' : code(n), what])),
    parts[e.tag] && `Parts that [the help](../help.md) of an app can speak of: ${parts[e.tag]}.`,
    gestures(e, ui),
  );
}
const MADE = '<!-- Written by pages.mjs from the elements, from api.mjs and from docs/notes. Change it there, and run the build. -->';

// The names and the types in helpers.d.ts, cut at each declaration, with the words before it.
const cuts = (source) => source.split(/\n(?=\/\*\*|export )/).reduce((out, s) => { if (out.length && !/^export /m.test(out.at(-1))) out[out.length - 1] += `\n${s}`; else out.push(s); return out; }, []).filter((s) => /^export /m.test(s)).map((s) => s.replace(/\n+(\/\/[^\n]*)?$/, '').trim());
const words = (s) => (/^\/\*\*([^]*?)\*\//.exec(s)?.[1] ?? '').replace(/\n \*/g, ' ').trim();

export function pages(ui) {
  const all = facts(ui).sort((a, b) => Object.keys(order).indexOf(a.tag) - Object.keys(order).indexOf(b.tag)), parts = partsFor(), out = {};
  for (const [part, [title, says]] of Object.entries(TITLES)) {
    const mine = all.filter((e) => e.part === part), notes = notesOf(part), more = PARTS[part].filter((n) => !mine.some((e) => e.name === n));
    const number = part === 'numbers' && join('## Every number', bases.ValueElement.says, notes['every-number'],
      attributes(Object.entries(ui.ValueElement.props).map(([name, initial]) => describe(name, initial, bases.ValueElement.attributes))),
      'In these types `V` is a number, and `{ low, high }` in a slider with two ends.',
      properties(Object.entries(bases.ValueElement.properties).map(([name, [type, what]]) => { const d = Object.getOwnPropertyDescriptor(ui.ValueElement.prototype, name); return { name, type, text: what, readonly: Boolean(d?.get && !d.set) }; })),
      methods(Object.entries(bases.ValueElement.methods).map(([line, what]) => ({ line, text: what }))),
      events(Object.entries(bases.ValueElement.events).map(([name, e]) => ({ name, detail: Array.isArray(e) ? e[0] : e, text: all[0].events.find((x) => x.name === name).text }))));
    out[`docs/elements/${part}.md`] = join(`# ${title}`, MADE, says, `\`import 'pro-ui/${part}'\`, or \`dist/parts/${part}.js\`. [What the tables say](README.md), and [what every element has](core.md#every-element).`,
      mine.map((e) => link(e, part)).join(' · '), notes[''], number, ...mine.map((e) => element(e, all, notes, parts, ui)), more.length && `This part also gives ${and(more.map((n) => `[${code(n)}](core.md#helpers)`))}.`);
  }
  out['docs/elements/core.md'] = core(ui);
  out['docs/elements/README.md'] = join('# The elements', MADE, text('docs/notes/README.md').replace(/^\s*<!--[^]*?-->/, '').trim(), `## All ${all.length} by their name`,
    table(['Element', 'What it is'], [...all].sort((a, b) => (a.tag < b.tag ? -1 : 1)).map((e) => [link(e), e.says])));
  return out;
}

function core(ui) {
  const source = text('helpers.d.ts').replace(/^(?:\/\/[^\n]*\n)+/, ''), all = cuts(source), notes = notesOf('core'), base = bases.ProElement, kind = (s) => /^export (?:interface|type) /m.test(s);
  const own = (head, d) => table([head, 'What it is'], Object.entries(d).map(([line, what]) => [code(line.replace(/^([$\w]+)\?/, '$1')), what])), commands = Object.values(globalThis[Symbol.for('pro-ui')].commands);
  const names = (s) => /^export (?:declare )?(?:class|function|const|interface|type) (\w+)/m.exec(s)[1], given = all.filter((s) => !kind(s));
  return join('# Core', MADE, "`import 'pro-ui/core'`, or `dist/parts/core.js`. What the elements are made with, for an element of your own and for an app that draws or writes as they do.", notes[''],
    '## Every element', notes['every-element'], properties(Object.entries(base.properties).map(([name, [type, what]]) => ({ name, type, text: what, readonly: !Object.getOwnPropertyDescriptor(ui.ProElement.prototype, name)?.set }))), methods(Object.entries(base.methods).map(([line, what]) => ({ line, text: what }))),
    '## An element of your own', notes['your-own'], own('What you write', Object.fromEntries(Object.entries(base.statics).map(([line, what]) => [`static ${line}`, what]))), own('What you have', base.own), 'A control of a number is a `ValueElement`, which also has:', own('What you have', bases.ValueElement.own),
    '## Helpers', notes.helpers, table(['Name', 'What it is'], given.map((s) => [code(names(s)), words(s)])), block('ts', given.map((s) => s.replace(/^\/\*\*[^]*?\*\/\n/, '')).join('\n')),
    '## What they hold and tell', 'The names of types that the tables of the elements use.', block('ts', all.filter(kind).join('\n')),
    '## Commands', notes.commands, table(['Command', 'Name', 'Keys', 'While this has the focus'], commands.map((c) => [code(c.id), c.label, ui.spell(c.keys, true), c.on ? and(c.on.split(', ').map(code)) : 'the page'])));
}

// ---- README.md: the size and the elements of each part, and how many there are.
const kb = (files) => files.reduce((sum, f) => sum + gzipSync(readFileSync(f)).length, 0) / 1024;
// A part with all that it brings in.
const withShared = (dir, file, seen = new Set()) => { if (!seen.has(file)) { seen.add(file); for (const [, f] of readFileSync(`${dir}/${file}`, 'utf8').matchAll(/(?:from|import)\s*"\.\/([\w-]+\.js)"/g)) withShared(dir, f, seen); } return seen; };
export function sizes(dist = 'dist') { const dir = `${dist}/parts`; return { all: kb([`${dist}/pro-ui.min.js`]), ...Object.fromEntries([...Object.keys(TITLES), 'core'].map((p) => [p, kb([...withShared(dir, `${p}.js`)].map((f) => `${dir}/${f}`))])) }; }
export function readme(source, ui, size) {
  const all = facts(ui), of = (part) => Object.keys(order).filter((tag) => all.find((e) => e.tag === tag).part === part);
  const list = table(['Part', 'KB gzipped', 'What is in it'], [...Object.entries(TITLES).map(([part, [title]]) => [`[${title}](docs/elements/${part}.md) \`pro-ui/${part}\``, Math.round(size[part]), of(part).map(code).join(' ')]), ['[Core](docs/elements/core.md) `pro-ui/core`', Math.round(size.core), 'What they are made with, for a control of your own']]);
  const put = (s, find, to) => { if (!find.test(s)) throw Error(`README.md has no ${find}`); return s.replace(find, to); };
  return put(put(put(source, /(<!-- parts[^>]*-->\n)[^]*?(<!-- \/parts -->)/, (_, a, b) => `${a}${list}${b}`), /\d+ KB gzipped/, `${Math.round(size.all)} KB gzipped`), /\d+ elements/, `${all.length} elements`);
}

export function write(ui) {
  const made = pages(ui), stands = new Set(existsSync(here('docs/elements')) ? readdirSync(here('docs/elements')) : []); mkdirSync(here('docs/elements'), { recursive: true });
  for (const [file, page] of Object.entries(made)) { writeFileSync(here(file), page); stands.delete(file.split('/').at(-1)); }
  for (const f of stands) console.warn(`docs/elements/${f} is the page of no part any more`);
  writeFileSync(here('README.md'), readme(text('README.md'), ui, sizes()));
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) write(await import('./dist/pro-ui.js'));
