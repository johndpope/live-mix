// The page: its bar, its commands and its four views. A view is made when it is first
// looked at, and each has a file of its own beside this one.
import * as ui from '../dist/pro-ui.js';
import { film } from './film.js';
import { sound } from './sound.js';
import { ambient } from './ambient.js';
import { gallery } from './gallery.js';
import book from './book.js';

const $ = (s) => document.querySelector(s), all = (s) => [...document.querySelectorAll(s)];
const query = new URLSearchParams(location.search), views = { editor: film, sound, ambient, controls: gallery }, made = {};

// Undo, for every control on the page, in one line.
const history = new ui.ProUndoStack();

// What a person looks at is no edit: it is kept out of undo.
for (const id of ['scene', 'scheme', 'scale', 'snap', 'help']) $(`#${id}`).addEventListener('change', (e) => e.stopPropagation(), true);

const scene = (name) => {
  const view = $(`#${name}`), first = view.querySelector(':scope > template');
  for (const m of all('main')) m.hidden = m !== view;
  $('#scene').value = name; document.body.dataset.scene = name;
  if (first) first.replaceWith(first.content);
  made[name] ??= views[name](view, { ui, history, query }) ?? {};
  for (const [k, v] of Object.entries(made)) v.shown?.(k === name);
};
const scheme = (v) => { document.documentElement.dataset.proScheme = v; $('#scheme').value = v; };
const scale = (v) => { document.documentElement.style.setProperty('--pro-scale', v); $('#scale').value = String(v); };
$('#scene').addEventListener('input', (e) => scene(e.detail.value)); $('#scheme').addEventListener('input', (e) => scheme(e.detail.value)); $('#scale').addEventListener('input', (e) => scale(e.detail.value));

// Every command by its name, and the same ones in the menu of a clip.
const now = () => made[document.body.dataset.scene] ?? {};
const commands = { light: () => scheme('paper'), dark: () => scheme('graphite'), split: () => now().split?.(), duplicate: () => now().duplicate?.(), remove: () => now().remove?.() };
for (const name of Object.keys(views)) commands[name] = () => scene(name);
for (const el of [$('#palette'), $('#clipmenu')]) el.addEventListener('pick', (e) => commands[e.detail.value]?.());
$('#find').onclick = () => $('#palette').show();
ui.tips(document);

// Help: the book of this page, and a switch that says and sets what the key of Help mode does.
const help = $('pro-help'); ui.help.add(book);
$('#help').addEventListener('input', (e) => { help.on = e.detail.value; });
help.addEventListener('change', () => { $('#help').on = help.on; });
help.addEventListener('ask', (e) => $('pro-toasts').say(`Here the agent of your app would get: “${e.detail.text}”`));

scheme(query.get('scheme') ?? 'graphite'); if (query.get('scale')) scale(query.get('scale'));
scene(views[query.get('scene')] ? query.get('scene') : 'editor');
Object.assign(window, { pro: { ui, history, scene, made } });
