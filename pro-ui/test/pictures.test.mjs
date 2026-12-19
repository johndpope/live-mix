import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { gesture, picture, pictures } from '../src/core/help-pictures.js';
import book from '../demo/book.js';
import { onPage } from './tools.mjs';

const t = onPage(), source = (at) => readFile(new URL(at, import.meta.url), 'utf8');
// What the help of an editor shows with a drawing. An app adds its own beside them.
const DRAWN = ['split', 'trim', 'ripple', 'move', 'slip', 'fade', 'crossfade', 'copy', 'loop', 'range', 'zoom', 'mark', 'key', 'bend', 'mute', 'solo', 'group', 'reorder', 'unlink', 'box', 'crop', 'compare', 'record', 'take', 'power', 'cable', 'launch', 'notes', 'velocity'];
// Lines of help that begin with no gesture, so they have no sign.
const NO_SIGN = ['Let go', 'Read it'];

test('each drawing is a picture of one size, with its own words, before and then after', () => {
  for (const word of DRAWN) assert.ok(pictures[word], `nobody drew ${word}`);
  const said = new Set();
  for (const [word, { says, draw }] of Object.entries(pictures)) {
    const all = picture(word);
    assert.match(all, /^<svg role="img" aria-label="[^"]+" width="294" height="40" viewBox="0 0 294 40">/, word);
    assert.match(says, /^[A-Z][^.]+, then [^.]+$/, `${word} says what is before, and what is after`);
    assert.ok(all.includes(`aria-label="${says}"`), word); assert.equal(all.replace(` role="img" aria-label="${says}"`, ''), draw(), word);
    assert.ok(!said.has(says), `${word} says what another says`); said.add(says);
  }
  for (const word of ['', 'nothing', 'constructor', undefined]) assert.equal(picture(word), '');
});

test('a drawing has only the colours of the tokens, and one of them for what changes', async () => {
  const tokens = await source('../src/tokens.css');
  for (const [word, { draw }] of Object.entries(pictures)) {
    const svg = draw(), used = new Set();
    for (const [, what, value] of svg.matchAll(/ (fill|stroke)="([^"]*)"/g)) {
      const name = /^var\((--pro-[a-z-]+)\)$/.exec(value)?.[1];
      assert.ok(value === 'none' || name, `${word}: ${what} is ${value}`);
      if (name) { assert.ok(tokens.includes(`${name}:`), `${word}: there is no ${name}`); used.add(name); }
    }
    assert.ok(used.has('--pro-accent') || used.has('--pro-warn'), `${word}: nothing in it changes`);
    assert.doesNotMatch(svg, /#[0-9a-f]{3}|rgb|<text|<image|<style|<animate|url\(|style=/i, `${word} is made of shapes alone`);
    assert.doesNotMatch(svg, /undefined|NaN|""/, word);
  }
});

test('the drawing of power has the power sign that is on the device, and the book names it so', () => {
  const svg = pictures.power.draw(), signs = [...svg.matchAll(/d="M48 9v5M44\.6 10\.9a4\.7 4\.7 0 1 0 6\.8 0"[^>]*stroke="([^"]*)"/g)].map(([, c]) => c);
  assert.deepEqual(signs, ['var(--pro-accent)', 'var(--pro-edge)'], 'lit while it is on, and as a line when it is off');
  for (const [id, it] of entries.filter(([, x]) => x.picture === 'power')) assert.match(it.how, /power sign/, id);
});

test('each gesture has its own sign, by the first words of a line of help', () => {
  const sign = (how, what) => /data-sign="(\w+)"/.exec(gesture(how, what))?.[1] ?? '';
  const is = {
    press: ['Click', 'Press', 'Tap', 'Click the number', '⌥ click', '⇧ click', 'Press beside it', '×', 'Tap …'],
    double: ['Double-click', 'Double click', 'Double tap', 'Tap twice'], hold: ['Hold', 'Hold the name', 'Hold, then drag', 'Hold, or right click'],
    drag: ['Drag', '⇧ drag', '⌥ drag', 'Drag a corner', 'Tap, then drag', 'Press or drag', 'Pull the plug onto a knob'],
    updown: ['Drag up', 'Drag up or right', 'Drag up and down', 'Drag its lower edge'], along: ['Slide', 'Drag sideways', 'Slide along the row', 'Drag an end', 'Swipe', 'Push left'],
    round: ['Take the ring', 'Ring, or two fingers'], wheel: ['Wheel', '⌘ wheel', 'Ctrl wheel'], right: ['Right click'], point: ['Point', 'Rest on it'],
    three: ['Three'], key: ['↑ ↓', '⇧', '⌥', 'Esc', 'Enter', 'Space', 'Delete', '⌘Z', 'Ctrl+Z', '⇧⌘Z', 'F2', '?', '*', '0 to 9', '{play}', '← →, held'], type: ['Type', 'Letters'], drop: ['Drop'],
  };
  for (const [name, all] of Object.entries(is)) for (const how of all) assert.equal(sign(how), name, how);
  // Two fingers do two things: which one, the rest of the line says.
  assert.equal(sign('Two fingers'), 'pinch'); assert.equal(sign('Two fingers', 'Zoom'), 'pinch'); assert.equal(sign('Two fingers', 'Turns it'), 'twist'); assert.equal(sign('Two fingers', 'Size it and turn it'), 'twist');
  for (const how of ['', 'Nothing of the kind', ...NO_SIGN]) assert.equal(gesture(how), '', how);
  const drawn = new Map();
  for (const how of Object.values(is).flat()) {
    const svg = gesture(how), name = sign(how);
    assert.match(svg, /^<svg width="16" height="16" viewBox="0 0 16 16" [^>]*stroke="currentColor"[^>]* aria-hidden="true"/, how);
    assert.doesNotMatch(svg, /var\(|#[0-9a-f]{3}|<text|NaN|undefined/i, how); drawn.set(name, svg.replace(/^<svg[^>]*>/, ''));
  }
  assert.equal(new Set(drawn.values()).size, drawn.size, 'no two of them are the same');
});

test('every line of help in the library begins with a gesture that has a sign, or stands on the list', async () => {
  const lines = await t.run(() => Object.entries(window.ui.names).flatMap(([name, C]) => ['mouse', 'finger'].flatMap((k) => (C.help?.[k] ?? []).map(([how, what]) => [how, what, name]))));
  // What a part says while it is worked is written as pairs in its own file.
  for (const file of await readdir(new URL('../src/elements/', import.meta.url))) for (const [, how, what] of (await source(`../src/elements/${file}`)).matchAll(/\[(?:finger \? 'Tap' : )?'([^'\n]+)', '([A-Z][^'\n]*)'\]/g)) if (/hands|transport/.test(file)) lines.push([how, what, file]);
  assert.ok(lines.length > 500, `${lines.length} lines are read`);
  const none = lines.filter(([how, what]) => !gesture(how, what)), left = [...new Set(none.map(([how]) => how))].sort();
  assert.deepEqual(left, [...NO_SIGN].sort(), none.map(([how, , where]) => `${where}: ${how}`).join('\n'));
});

// The book of the page to try, with the parts of each entry after it.
const entries = Object.entries(book).flatMap(([id, it]) => [[id, it], ...Object.entries(it.parts ?? {}).map(([part, x]) => [`${id}.${part}`, x])]);

test('every entry of the book is named on the page, and every name on the page is in the book', async () => {
  const page = await source('../demo/index.html'), scripts = await Promise.all(['demo', 'ambient', 'film', 'sound'].map((f) => source(`../demo/${f}.js`)));
  const named = new Set([page, ...scripts].flatMap((text) => [...text.matchAll(/data-pro-help="([^"]*)"/g)].map((m) => m[1]))), ids = new Set(entries.map(([id]) => id));
  assert.deepEqual([...named].filter((id) => !ids.has(id)), [], 'named on the page, and not in the book');
  assert.deepEqual(Object.keys(book).filter((id) => !named.has(id)), [], 'in the book, and nothing on the page is it');
  // A control has an entry of its own, or is a part of the thing around it that has one.
  const without = await t.run((html) => {
    const kinds = 'button field slider segment select switch knob pad search list tabs words undo transport timeline lane clip mark automation stage box panel mixer strip chain device eq dynamics lfo keyboard info'.split(' ').map((k) => `pro-${k}`).join(), root = new DOMParser().parseFromString(html, 'text/html'), all = [root, ...[...root.querySelectorAll('template')].map((x) => x.content)];
    return all.flatMap((x) => [...x.querySelectorAll(kinds)]).filter((el) => ![el, el.parentElement].some((n) => n?.dataset?.proHelp) && !el.hasAttribute('fixed')).map((el) => el.cloneNode().outerHTML);
  }, page);
  assert.deepEqual(without, []);
});

test('the words of the book are plain: what a thing does, in a few sentences, with no key written out', async () => {
  const commands = await source('../src/core/keys.js'), page = await source('../demo/index.html');
  for (const [id, it] of entries) {
    const { label, how, keys = '', words = [], picture: drawn } = it, said = [how, it.after, it.first, it.where].filter(Boolean);
    assert.ok(label && label.split(' ').length <= 4 && !label.endsWith('.'), `${id}: the label is “${label}”`);
    const sentences = how.match(/[.!?](?=\s|$)/g) ?? []; assert.ok(sentences.length >= 1 && sentences.length <= 3 && /[.]$/.test(how), `${id}: ${how}`);
    for (const text of said) {
      assert.doesNotMatch(text, /\b(simply|just|easily|please)\b|!|—/i, id);
      assert.doesNotMatch(text, /[⌘⌥⇧⌃⌫⌦↩⎋]|\b(Cmd|Command|Ctrl|Control|Option|Alt|Shift|Esc|Escape|Enter|Return|Backspace|Spacebar|Tab)\b|\b\w+ key\b/, `${id} writes a key in words`);
    }
    for (const text of [it.after, it.first].filter(Boolean)) assert.match(text, /^[A-Z].*\.$/, id);
    assert.ok(it.where, `${id} says where it is`); assert.doesNotMatch(it.where, /\.$/, id);
    // Other words for it are ones that its label has not, or a few together as a person types them.
    assert.equal(new Set(words).size, words.length, id); for (const w of words) { assert.match(w, /^[\p{Ll}\d]+( [\p{Ll}\d]+){0,3}$/u, `${id}: ${w}`); assert.ok(!label.toLowerCase().split(/[^\p{L}\d]+/u).includes(w), `${id}: ${w} is in its label`); }
    if (drawn) assert.ok(pictures[drawn], `${id}: nobody drew ${drawn}`);
    for (const one of keys.split(', ').filter(Boolean)) {
      const of = /^\{([\w-]+)\}$/.exec(one)?.[1];
      if (of) assert.match(commands, new RegExp(`[ {]'?${of}'?: \\['`), `${id}: there is no command ${of}`); else assert.match(one, /^((mod|ctrl|alt|shift)\+)*([a-z]|f\d|[/=\-+[\]])$/, id);
    }
    for (const x of Object.values(it.parts ?? {})) assert.ok(!drawn || x.picture !== drawn, `${id} and a part of it show the same picture`);
  }
  // What a button says its key is, its entry says too.
  let same = 0;
  for (const [tag] of page.matchAll(/<pro-(?:button|search)[^>]*data-pro-help[^>]*>/g)) {
    const id = /data-pro-help="([^"]*)"/.exec(tag)[1], keys = / keys="([^"]+)"/.exec(tag)?.[1] ?? '', mine = (book[id].keys ?? '').replace(/\{([\w-]+)\}/, (_, of) => new RegExp(`[ {]'?${of}'?: \\['([^']+)'`).exec(commands)[1]);
    assert.equal(mine, keys, id); same += Boolean(keys);
  }
  assert.ok(same > 10, `${same} buttons have a key`);
});
