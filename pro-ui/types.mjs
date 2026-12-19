// The types come from the elements themselves and from api.mjs, so they cannot fall behind.
import { readFileSync, writeFileSync } from 'node:fs';
import { bases, describe, facts, PARTS } from './facts.mjs';
const out = process.env.OUT ?? 'dist';
const ui = await import(`./${out}/pro-ui.js`), all = facts(ui), by = new Map(all.map((e) => [e.name, e]));

const doc = (text, room = '  ') => (text ? `${room}/** ${text.replaceAll('*/', '*\\/')} */\n` : '');
const key = (name) => (/^[$\w]+$/.test(name) ? name : `'${name}'`);
const lines = (list, line) => list.map(line).join('\n');
const hears = (name, tag, told) => ['add', 'remove'].map((how) => `  ${how}EventListener<K extends keyof ${told}>(type: K, listener: (this: ${name}, e: ${told}[K]) => any, options?: boolean | ${how === 'add' ? 'AddEventListenerOptions' : 'EventListenerOptions'}): void;
  ${how}EventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | ${how === 'add' ? 'AddEventListenerOptions' : 'EventListenerOptions'}): void;`).join('\n');
const eventsOf = (e, room) => lines(e.events, (x) => `${doc(x.text, room)}${room}${key(x.name)}: ${x.detail};`);

// What every element has, and what every control of a number has.
const base = (name, extend) => {
  const d = bases[name], C = ui[name], props = Object.entries(d.attributes ? C.props : {}).map(([p, initial]) => describe(p, initial, d.attributes)).map((a) => `${doc(a.text)}  ${a.name}: ${a.type};`);
  const readonly = (p) => { const x = Object.getOwnPropertyDescriptor(C.prototype, p); return x?.get && !x.set ? 'readonly ' : ''; };
  return `${doc(d.says, '')}export class ${name}${extend} {
${lines(Object.entries(d.statics ?? {}), ([line, text]) => `${doc(text)}  static ${line};`)}${props.join('\n')}
${lines(Object.entries(d.properties), ([p, [t, text]]) => `${doc(text)}  ${readonly(p)}${p}: ${t};`)}
${lines(Object.entries(d.methods), ([line, text]) => `${doc(text)}  ${line};`)}

  // For a class of your own.
${lines(Object.entries(d.own), ([line, text]) => `${doc(text)}  ${line};`)}
}`;
};

const element = (e) => {
  const alone = e.base === 'ProElement', head = `${e.name}${e.generic ? `<${e.generic}>` : ''}`, name = `${e.name}${e.generic ? '<V>' : ''}`, up = by.get(e.base);
  const props = e.attributes.filter((a) => alone || !a.above || (a.mine && !up?.attributes.find((x) => x.name === a.name && x.type === a.type)));
  const told = e.generic ? `Told<{ ${e.events.map((x) => `${key(x.name)}: ${x.detail}`).join('; ')} }>` : `Told<ProEvents['${e.tag}']>`;
  return `/** \`<${e.tag}>\` ${e.says.replaceAll('*/', '*\\/')} */
export class ${head} extends ${e.base} {
${[...props.map((a) => `${doc(a.text)}  ${a.name}: ${a.type};`), ...e.properties.filter((p) => !p.inherited).map((p) => `${doc(p.text)}  ${p.readonly ? 'readonly ' : ''}${p.name}: ${p.type};`), ...e.methods.filter((m) => !m.inherited).map((m) => `${doc(m.text)}  ${m.line};`)].join('\n')}
${hears(name, e.tag, told)}
}`;
};

// What an attribute can be given in markup, and in JSX.
const given = (a) => ({ words: a.type, number: 'number | string', boolean: "boolean | '' | 'true' | 'false'", text: /^string$|boolean/.test(a.type) ? a.type : 'string', string: 'string' })[a.given];
const attributeType = (a) => (a.name === 'color' ? 'string | number' : given(a));
const plain = (e) => (e.generic ? { ...e, events: e.events.map((x) => ({ ...x, detail: x.detail.replace(/\bV\b/g, 'number | Range') })) } : e);

const helpers = readFileSync('helpers.d.ts', 'utf8').replace(/^\/\/ What a control is made with[^]*?\n\n/, '');
// The names of types that stand in helpers.d.ts, and which of them a text mentions.
const kinds = [...helpers.matchAll(/^export (?:type|interface) (\w+)/gm)].map(([, n]) => n), mentions = (text, names) => names.filter((n) => new RegExp(`(?<![.'\\w])${n}\\b(?!')`).test(text));
const head = '// Made by types.mjs from the elements and from api.mjs. Do not edit.\n';
writeFileSync(`${out}/pro-ui.d.ts`, `${head}
${helpers}
${base('ProElement', ' extends HTMLElement')}

${base('ValueElement', '<V = number> extends ProElement')}

${all.map(element).join('\n\n')}

/** What each element tells: the \`detail\` of its events. An event of an element inside comes up to it too, so look at \`e.target\` where there are any. */
export interface ProEvents {
${lines(all.map(plain), (e) => `  '${e.tag}': {\n${eventsOf(e, '    ')}\n  };`)}
}

/** What each element takes in markup. */
export interface ProAttributes {
${lines(all, (e) => `  '${e.tag}': { ${e.attributes.map((a) => `${key(a.attribute)}?: ${attributeType(a)}`).join('; ')} };`)}
}

declare global {
  interface HTMLElementTagNameMap {
${lines(all, (e) => `    '${e.tag}': ${e.name};`)}
  }
}
`);

// React 19. A name with no capital is an attribute on a server and a property on a page. Of one
// with a capital both ways are known: \`fade-in\` the attribute, and \`fadeIn\` the property.
const inJsx = (e) => {
  const seen = new Set(e.attributes.map((a) => a.name));
  return [...e.attributes.flatMap((a) => {
    const one = attributeType(a), both = [...new Set([...one.split(' | '), ...a.type.split(' | ')])].join(' | '), wide = a.given === 'text' && a.type !== 'string' ? `${one} | ${a.type}` : both;
    return a.attribute === a.name ? [`${a.name}?: ${wide}`] : [`'${a.attribute}'?: ${one}`, `${a.name}?: ${a.type}`];
  }), ...e.properties.filter((p) => !p.readonly && !seen.has(p.name)).map((p) => `${p.name}?: ${p.type}`)].join('; ').replace(/\bV\b/g, 'number | Range');
};
const jsx = all.map((e) => `      '${e.tag}': Pro<ui.${e.name}, { ${inJsx(e)} }, ui.ProEvents['${e.tag}']>;`).join('\n');
writeFileSync(`${out}/react.d.ts`, `${head}
// The elements in the JSX of React 19. Bring them in once: \`import 'pro-ui/react'\`.
import type { Attributes, HTMLAttributes, Ref, SyntheticEvent } from 'react';
import type * as ui from './pro-ui.js';
import type { ${mentions(jsx, [...kinds, 'ProKeys', 'ProUndoStack', ...all.map((e) => e.name)]).join(', ')} } from './pro-ui.js';
export * from './pro-ui.js';

/** \`onInput\` and \`onChange\` are React's own, so the detail is in \`e.nativeEvent.detail\`. */
type Reacts<T, E> = { [K in keyof E & ('input' | 'change') as K extends 'input' ? 'onInput' : 'onChange']?: (e: SyntheticEvent<T, CustomEvent<E[K]>>) => void };
/** Every other event is written as it is called, after \`on\`: \`onclose-tab\`, \`onrefused\`. It is the event itself, with \`e.detail\`. */
type Own<E> = { [K in Exclude<keyof E, 'input' | 'change'> & string as \`on\${K}\`]?: (e: CustomEvent<E[K]>) => void };
export type Pro<T, P, E> = Omit<HTMLAttributes<T>, keyof P | 'onInput' | 'onChange'> & Attributes & P & Reacts<T, E> & Own<E> & { ref?: Ref<T>; class?: string; for?: string };

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
${jsx}
    }
  }
}
`);

// A part gives what its file in src/parts names, and the kinds of things that its elements hold.
for (const [part, names] of Object.entries(PARTS)) {
  const told = all.filter((e) => e.part === part).map((e) => element(e) + eventsOf(e, '')).join('\n'), types = part === 'core' ? [...kinds, 'ProEvents', 'ProAttributes'] : mentions(told, kinds);
  writeFileSync(`${out}/parts/${part}.d.ts`, `${head}export { ${names.join(', ')} } from '../pro-ui.js';\n${types.length ? `export type { ${types.join(', ')} } from '../pro-ui.js';\n` : ''}`);
}

console.log(`${all.length} elements typed`);
